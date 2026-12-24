import { createHash } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import { AGREEMENT_FIELDS } from './certificate/agreement.js'
import { HttpError } from './errors.js'

// Vercel refuses responses over 4.5 MB, and each investor's copy adds a page to this.
const MAX_BYTES = 3 * 1024 * 1024
const ADDRESS = /^[\p{Script=Latin}\p{M}\d .,'’&()/#:;-]+$/u

/** Latin script only, like names, because it is printed in the same typeface. */
export function cleanAddress(value) {
  const address = String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ')
  if (address.length < 10 || address.length > 200) {
    throw new HttpError(400, 'Enter your full address, between 10 and 200 characters.')
  }
  if (!ADDRESS.test(address) || !/\p{L}/u.test(address)) {
    throw new HttpError(400, 'The address can only use Latin letters, numbers, spaces and simple punctuation.')
  }
  return address
}

/**
 * Versions of the Shareholders' Agreement. They live in the database rather than in the code because the
 * repository is public. A version never changes once added, so what an investor accepted can always be reproduced.
 * With no version switched on, checkout doesn't mention an agreement.
 */
export function createAgreements(db) {
  return {
    current: async () => (await db.one('SELECT version FROM agreements WHERE active')) ?? null,
    find: version => db.one('SELECT * FROM agreements WHERE version = $1', [version]),
    list: () => db.query('SELECT version, active, sha256, octet_length(pdf) AS bytes, added_at FROM agreements ORDER BY added_at'),

    /** Stores a version without switching it on. Returns the names of the gaps that will be filled for each investor. */
    async add(version, pdf) {
      if (!/^[\w.-]{1,40}$/.test(version ?? '')) throw new Error('Give the version a short name such as 2027-01-15.')
      if (pdf.length > MAX_BYTES) throw new Error('The PDF is over 3 MB. Export a smaller one.')
      const document = await PDFDocument.load(pdf).catch(() => { throw new Error('That file is not a PDF, or it is password-protected.') })
      const fields = document.getForm().getFields().map(field => field.getName())
      const unknown = fields.filter(name => !Object.hasOwn(AGREEMENT_FIELDS, name))
      if (unknown.length) throw new Error(`The PDF has form fields that can't be filled: ${unknown.join(', ')}. Use ${Object.keys(AGREEMENT_FIELDS).join(', ')}.`)
      const added = await db.run(
        'INSERT INTO agreements (version, pdf, sha256, active, added_at) VALUES ($1, $2, $3, FALSE, $4) ON CONFLICT DO NOTHING',
        [version, pdf, createHash('sha256').update(pdf).digest('hex'), Date.now()],
      )
      if (!added) throw new Error(`Version ${version} already exists and can't be replaced. Use a new version name.`)
      return fields
    },

    /** Makes this the version buyers must accept, or with null stops asking for one. */
    async activate(version) {
      await db.transaction(async tx => {
        await tx.run('UPDATE agreements SET active = FALSE WHERE active')
        if (version !== null && !(await tx.run('UPDATE agreements SET active = TRUE WHERE version = $1', [version]))) {
          throw new Error(`There is no version ${version}.`)
        }
      })
    },
  }
}

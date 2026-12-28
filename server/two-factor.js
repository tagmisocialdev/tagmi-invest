import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { renderSVG } from 'uqr'
import { passwordMatches } from './auth.js'
import { randomCode } from './db.js'
import { HttpError } from './errors.js'
import { DatabaseStore } from './rate-limit-store.js'
import { currentStep, toBase32, totpCode } from './totp.js'

const RECOVERY_CODES = 8
const MAX_ATTEMPTS = 10
const WINDOW_MS = 15 * 60 * 1000

const cleanCode = value => String(value ?? '').replace(/[\s-]/g, '').toUpperCase()
const hashCode = code => createHash('sha256').update(code).digest('hex')

/** The step a code belongs to, allowing for a phone clock up to 30 seconds out, or null when it is wrong. */
function matchingStep(secret, code) {
  if (!/^\d{6}$/.test(code)) return null
  const now = currentStep()
  return [now, now - 1, now + 1].find(step => timingSafeEqual(Buffer.from(totpCode(secret, step)), Buffer.from(code))) ?? null
}

/** Codes from Google Authenticator, or any app like it. */
export function createTwoFactor({ db, mailer }) {
  // Counted per account, because six digits could otherwise be guessed from many addresses at once.
  const attempts = new DatabaseStore(db, 'code:')
  attempts.init({ windowMs: WINDOW_MS })
  async function countAttempt(userId) {
    if ((await attempts.increment(userId)).totalHits > MAX_ATTEMPTS) {
      throw new HttpError(429, 'Too many codes tried. Please wait 15 minutes and try again.')
    }
  }

  async function account(userId, password) {
    const user = await db.one('SELECT * FROM users WHERE id = $1', [userId])
    if (password !== undefined && !(await passwordMatches(String(password ?? '').slice(0, 200), user.password_hash))) {
      throw new HttpError(400, 'That password is not correct.')
    }
    return user
  }

  /**
   * Throws unless the code is right. Each code works once, so one seen over a shoulder is useless.
   * Never call this inside a transaction: it would wait for a connection the transaction is holding.
   */
  async function verify(userId, value) {
    const code = cleanCode(value)
    if (!code) throw new HttpError(400, 'Enter the 6-digit code from your authenticator app.')
    await countAttempt(userId)
    const user = await account(userId)
    const step = user.totp_enabled_at ? matchingStep(user.totp_secret, code) : null
    const accepted = step === null
      ? await db.run('DELETE FROM recovery_codes WHERE user_id = $1 AND code_hash = $2', [userId, hashCode(code)])
      : await db.run('UPDATE users SET totp_last_step = $1 WHERE id = $2 AND totp_last_step < $1', [step, userId])
    if (!accepted) throw new HttpError(400, 'That code is wrong or was already used. Wait for the next one and try again.')
    await attempts.resetKey(userId)
  }

  return {
    verify,

    /** Makes a new key. Nothing is protected until enable() proves the app has it. */
    async setup({ id }, body) {
      const user = await account(id, body.password ?? '')
      const secret = toBase32(randomBytes(20))
      const saved = await db.run('UPDATE users SET totp_secret = $1 WHERE id = $2 AND totp_enabled_at IS NULL', [secret, id])
      if (!saved) throw new HttpError(409, 'Google Authenticator is already on for this account.')
      const uri = `otpauth://totp/${encodeURIComponent(`TagMi:${user.email}`)}?secret=${secret}&issuer=TagMi`
      return { secret, uri, qr: `data:image/svg+xml,${encodeURIComponent(renderSVG(uri, { border: 2 }))}` }
    },

    /** Returns the recovery codes. Only their hashes are kept, so this is the one time they can be shown. */
    async enable({ id }, body) {
      await countAttempt(id)
      const user = await account(id)
      const step = user.totp_secret && matchingStep(user.totp_secret, cleanCode(body.code))
      if (!step) throw new HttpError(400, 'That code is not right. Check that your phone’s time is set automatically, then try the next code.')
      const codes = Array.from({ length: RECOVERY_CODES }, () => randomCode(10))
      await db.transaction(async tx => {
        // Matching the key too means a setup restarted in another tab can't be confirmed with the old one's code.
        const enabled = await tx.run(
          'UPDATE users SET totp_enabled_at = $1, totp_last_step = $2 WHERE id = $3 AND totp_enabled_at IS NULL AND totp_secret = $4',
          [Date.now(), step, id, user.totp_secret],
        )
        if (!enabled) throw new HttpError(409, 'Google Authenticator is already on for this account.')
        await tx.run('DELETE FROM recovery_codes WHERE user_id = $1', [id])
        for (const code of codes) await tx.run('INSERT INTO recovery_codes VALUES ($1, $2)', [id, hashCode(code)])
      })
      await attempts.resetKey(id)
      return { recoveryCodes: codes.map(code => `${code.slice(0, 5)}-${code.slice(5)}`) }
    },

    async disable({ id }, body) {
      const user = await account(id, body.password ?? '')
      await verify(id, body.code)
      await turnOff(db, id)
      mailer.sendNotice(user, 'Google Authenticator was turned off',
        'Google Authenticator was just turned off for your TagMi account. If this was not you, reset your password now and contact us.')
    },
  }
}

export const turnOff = (db, userId) => db.transaction(async tx => {
  await tx.run('UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = $1', [userId])
  await tx.run('DELETE FROM recovery_codes WHERE user_id = $1', [userId])
})

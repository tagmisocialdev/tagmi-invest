import { INVESTOR_UNITS, TOTAL_UNITS, formatUnits, parseUnits } from '../shared/offering.js'
import { cleanEmail } from './auth.js'
import { lockStock } from './db.js'
import { HttpError } from './errors.js'

// Allocations come out of the company's own part, so they never reduce what is on sale to the public.
const COMPANY_UNITS = TOTAL_UNITS - INVESTOR_UNITS

function cleanReason(value, message) {
  const reason = String(value ?? '').trim().replace(/\s+/g, ' ')
  if (reason.length < 3 || reason.length > 200) throw new HttpError(400, message)
  return reason
}

/** Equity an admin gives to someone who didn't buy it, such as a marketer. Removing it keeps the record. */
export function createAllocations({ db, mailer }) {
  async function available(q) {
    return COMPANY_UNITS - (await q.one('SELECT COALESCE(SUM(units), 0)::BIGINT AS n FROM allocations WHERE removed_at IS NULL')).n
  }

  async function check(q, body) {
    const units = typeof body.units === 'number' ? parseUnits(body.units) : null
    if (!units) throw new HttpError(400, 'Enter a whole number of units.')
    const reason = cleanReason(body.reason, 'Say what the equity is for, up to 200 characters.')
    const email = cleanEmail(body.email)
    const user = await q.one('SELECT id, name, email FROM users WHERE email = $1', [email])
    if (!user) throw new HttpError(404, 'No account has that email. Ask them to create one on this site first.')
    const left = await available(q)
    if (units > left) throw new HttpError(409, `Only ${formatUnits(left)} can still be allocated.`)
    return { units, reason, user }
  }

  return {
    /** What a person holds, for their own dashboard. */
    forUser: user => db.query(
      'SELECT id, units, reason, created_at AS "createdAt" FROM allocations WHERE user_id = $1 AND removed_at IS NULL ORDER BY id DESC',
      [user.id],
    ),

    async list() {
      const allocations = await db.query(
        `SELECT a.id, a.units, a.reason, a.created_at AS "createdAt", a.removed_at AS "removedAt", a.remove_reason AS "removeReason",
           u.name AS holder, u.email, added.name AS "addedBy", removed.name AS "removedBy"
         FROM allocations a JOIN users u ON u.id = a.user_id JOIN users added ON added.id = a.added_by LEFT JOIN users removed ON removed.id = a.removed_by
         ORDER BY a.id DESC`,
      )
      return { allocations, unitsAvailable: await available(db) }
    },

    /** Names the person the email belongs to, so the admin can be sure before adding. */
    async preview(body) {
      const { user } = await check(db, body)
      return { name: user.name, email: user.email }
    },

    async add(admin, body) {
      const { units, reason, user } = await db.transaction(async tx => {
        await lockStock(tx)
        const checked = await check(tx, body)
        await tx.run('INSERT INTO allocations (user_id, units, reason, added_by, created_at) VALUES ($1, $2, $3, $4, $5)',
          [checked.user.id, checked.units, checked.reason, admin.id, Date.now()])
        return checked
      })
      mailer.sendNotice(user, `You were allocated ${formatUnits(units)} of TagMi`,
        `TagMi allocated ${formatUnits(units)} to you. For: ${reason}\n\nThey are now on your dashboard.`)
    },

    async remove(admin, id, body) {
      const reason = cleanReason(body.reason, 'Say why it is being removed, up to 200 characters.')
      const removed = /^\d{1,9}$/.test(id) && await db.one(
        `UPDATE allocations a SET removed_at = $1, removed_by = $2, remove_reason = $3 FROM users u
         WHERE a.id = $4 AND a.removed_at IS NULL AND u.id = a.user_id RETURNING a.units, u.name, u.email`,
        [Date.now(), admin.id, reason, Number(id)],
      )
      if (!removed) throw new HttpError(409, 'This allocation was already removed. Refresh the page.')
      mailer.sendNotice(removed, `${formatUnits(removed.units)} removed from your TagMi account`,
        `TagMi removed an allocation of ${formatUnits(removed.units)} from your account. Reason: ${reason}`)
    },
  }
}

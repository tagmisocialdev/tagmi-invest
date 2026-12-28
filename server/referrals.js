import { REFERRAL_PERCENTS, commissionMinor, formatMoney } from '../shared/offering.js'
import { USERNAME_HINT, USERNAME_PATTERN } from '../shared/username.js'
import { HttpError } from './errors.js'

// Names people could mistake for TagMi itself.
const RESERVED = /^tagmi|^(admin|support|official|help|staff|security)$/

/** Every movement of referral earnings. A person's balance in a currency is the sum of theirs. */
export const LEDGER = `
  SELECT referrer_id AS user_id, currency, amount_minor FROM commissions WHERE status = 'due'
  UNION ALL SELECT user_id, currency, -amount_minor FROM withdrawals WHERE status <> 'rejected'
  UNION ALL SELECT user_id, currency, -amount_minor FROM orders WHERE paid_with_earnings`

/** A username that is free to use, in lower case. */
export async function cleanUsername(db, value) {
  const username = String(value ?? '').trim().toLowerCase()
  if (!new RegExp(`^${USERNAME_PATTERN}$`).test(username)) throw new HttpError(400, `Choose a username of ${USERNAME_HINT}`)
  const taken = RESERVED.test(username)
    || await db.one('SELECT id FROM users WHERE username = $1 OR referral_code = $2', [username, username.toUpperCase()])
  if (taken) throw new HttpError(409, 'That username is taken. Try another one.')
  return username
}

// A person can refer others once they have bought units themselves. Equity given by an admin doesn't count.
const HAS_BOUGHT = "EXISTS (SELECT 1 FROM orders WHERE user_id = users.id AND status = 'paid')"

export function createReferrals({ db, config }) {
  // Below zero when a commission was cancelled after it had been spent.
  async function balances(q, userId) {
    const rows = await q.query(`SELECT currency, SUM(amount_minor)::BIGINT AS n FROM (${LEDGER}) l WHERE user_id = $1 GROUP BY currency`, [userId])
    return Object.fromEntries(rows.map(({ currency, n }) => [currency, n]))
  }

  return {
    async requireBalance(q, userId, currency, amountMinor) {
      const balance = (await balances(q, userId))[currency] ?? 0
      if (amountMinor > balance) {
        throw new HttpError(409, `Your available referral earnings are ${formatMoney(Math.max(0, balance), currency)}.`)
      }
    },

    /** Set once and then fixed, so a link someone shared can never start paying a different person. */
    async chooseUsername(user, body) {
      const username = await cleanUsername(db, body.username)
      const changed = await db.run('UPDATE users SET username = $1 WHERE id = $2 AND username IS NULL', [username, user.id])
        .catch(error => {
          if (error.code === '23505') throw new HttpError(409, 'That username is taken. Try another one.')
          throw error
        })
      if (!changed) throw new HttpError(409, 'You have already chosen your username.')
    },

    /** The account a code belongs to, or null when no code was given. */
    async referrerId(value) {
      const code = String(value ?? '').trim().replace(/^@/, '')
      if (!config.referralsEnabled || !code) return null
      const referrer = await db.one(`SELECT id, ${HAS_BOUGHT} AS active FROM users WHERE username = $1 OR referral_code = $2`, [code.toLowerCase(), code.toUpperCase()])
      if (!referrer) throw new HttpError(400, 'That referral code was not recognised. Check it, or leave it empty.')
      if (!referrer.active) throw new HttpError(400, 'That referral code is not active yet. Ask the person who gave it to you, or leave it empty.')
      return referrer.id
    },

    /** Call with the transaction that marks the order paid. Pays each referrer above the buyer, up to the last level. */
    async record(tx, order, now) {
      // Buying with earnings brings in no new money, so it earns nobody a commission.
      if (!config.referralsEnabled || order.paid_with_earnings) return
      const referrers = await tx.query(
        `WITH RECURSIVE upline AS (
           SELECT referred_by AS id, 1 AS level FROM users WHERE id = $1
           UNION ALL
           SELECT u.referred_by, upline.level + 1 FROM upline JOIN users u ON u.id = upline.id WHERE upline.level < $2
         ) SELECT id, level FROM upline WHERE id IS NOT NULL ORDER BY level`,
        [order.user_id, REFERRAL_PERCENTS.length],
      )
      for (const { id, level } of referrers) {
        await tx.run(
          `INSERT INTO commissions (tx_ref, level, referrer_id, currency, amount_minor, status, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, 'due', $6, $6)`,
          [order.tx_ref, level, id, order.currency, commissionMinor(order.amount_minor, level), now],
        )
      }
    },

    /** Never says who bought: a referrer has no right to see another investor's purchases by name. */
    async summary(user) {
      if (!config.referralsEnabled) throw new HttpError(404, 'The referral programme is not open.')
      const { username, referral_code: firstCode, active } = await db.one(
        `SELECT username, referral_code, ${HAS_BOUGHT} AS active FROM users WHERE id = $1`, [user.id],
      )
      // Null until their first purchase.
      const code = active ? username ?? firstCode : null
      const commissions = await db.query(
        `SELECT c.level, c.currency, c.amount_minor AS "amountMinor", o.amount_minor AS "purchaseMinor", c.status, c.created_at AS "createdAt"
         FROM commissions c JOIN orders o ON o.tx_ref = c.tx_ref
         WHERE c.referrer_id = $1 ORDER BY c.created_at DESC, c.level`,
        [user.id],
      )
      const withdrawals = await db.query(
        `SELECT currency, amount_minor AS "amountMinor", bank_name AS "bankName", RIGHT(account_number, 4) AS "accountEnding",
           status, note, created_at AS "createdAt"
         FROM withdrawals WHERE user_id = $1 ORDER BY id DESC`,
        [user.id],
      )
      const paidOut = {}
      for (const { status, currency, amountMinor } of [...commissions, ...withdrawals]) {
        if (status === 'paid') paidOut[currency] = (paidOut[currency] ?? 0) + amountMinor
      }
      const invited = await db.query(
        `WITH RECURSIVE downline AS (
           SELECT id, 1 AS level FROM users WHERE referred_by = $1
           UNION ALL
           SELECT u.id, downline.level + 1 FROM downline JOIN users u ON u.referred_by = downline.id WHERE downline.level < $2
         ) SELECT level, COUNT(*) AS n FROM downline GROUP BY level`,
        [user.id, REFERRAL_PERCENTS.length],
      )
      return {
        username,
        code,
        link: code && `${config.appUrl}/?ref=${code}`,
        /** How many people are at each level, direct referrals first. */
        invited: REFERRAL_PERCENTS.map((_, index) => invited.find(({ level }) => level === index + 1)?.n ?? 0),
        balances: await balances(db, user.id),
        paidOut,
        commissions,
        withdrawals,
      }
    },
  }
}

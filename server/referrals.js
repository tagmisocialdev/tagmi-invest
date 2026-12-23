import { REFERRAL_PERCENTS, commissionMinor } from '../shared/offering.js'
import { HttpError } from './errors.js'

export function createReferrals({ db, config }) {
  return {
    /** The account a code belongs to, or null when no code was given. */
    async referrerId(value) {
      const code = String(value ?? '').trim().toUpperCase()
      if (!config.referralsEnabled || !code) return null
      const referrer = await db.one('SELECT id FROM users WHERE referral_code = $1', [code])
      if (!referrer) throw new HttpError(400, 'That referral code was not recognised. Check it, or leave it empty.')
      return referrer.id
    },

    /** Call with the transaction that marks the order paid. Pays each referrer above the buyer, up to the last level. */
    async record(tx, order, now) {
      if (!config.referralsEnabled) return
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
      const { referral_code: code } = await db.one('SELECT referral_code FROM users WHERE id = $1', [user.id])
      const commissions = await db.query(
        `SELECT c.level, c.currency, c.amount_minor AS "amountMinor", o.amount_minor AS "purchaseMinor", c.status, c.created_at AS "createdAt"
         FROM commissions c JOIN orders o ON o.tx_ref = c.tx_ref
         WHERE c.referrer_id = $1 ORDER BY c.created_at DESC, c.level`,
        [user.id],
      )
      const totals = { due: {}, paid: {} }
      for (const { status, currency, amountMinor } of commissions) {
        if (status !== 'void') totals[status][currency] = (totals[status][currency] ?? 0) + amountMinor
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
        code,
        link: `${config.appUrl}/?ref=${code}`,
        /** How many people are at each level, direct referrals first. */
        invited: REFERRAL_PERCENTS.map((_, index) => invited.find(({ level }) => level === index + 1)?.n ?? 0),
        totals,
        commissions,
      }
    },
  }
}

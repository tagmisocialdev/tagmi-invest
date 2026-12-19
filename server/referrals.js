import { commissionMinor } from '../shared/offering.js'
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

    /** Call with the transaction that marks the order paid. One level only: nobody above the referrer earns. */
    async record(tx, order, now) {
      if (!config.referralsEnabled) return
      const { referred_by: referrerId } = await tx.one('SELECT referred_by FROM users WHERE id = $1', [order.user_id])
      if (!referrerId) return
      await tx.run("INSERT INTO commissions VALUES ($1, $2, $3, $4, 'due', $5, $6)",
        [order.tx_ref, referrerId, order.currency, commissionMinor(order.amount_minor), now, now])
    },

    /** Never says who bought: a referrer has no right to see another investor's purchases by name. */
    async summary(user) {
      if (!config.referralsEnabled) throw new HttpError(404, 'The referral programme is not open.')
      const { referral_code: code } = await db.one('SELECT referral_code FROM users WHERE id = $1', [user.id])
      const commissions = await db.query(
        `SELECT c.currency, c.amount_minor AS "amountMinor", o.amount_minor AS "purchaseMinor", c.status, c.created_at AS "createdAt"
         FROM commissions c JOIN orders o ON o.tx_ref = c.tx_ref
         WHERE c.referrer_id = $1 ORDER BY c.created_at DESC`,
        [user.id],
      )
      const totals = { due: {}, paid: {} }
      for (const { status, currency, amountMinor } of commissions) {
        if (status !== 'void') totals[status][currency] = (totals[status][currency] ?? 0) + amountMinor
      }
      return {
        code,
        link: `${config.appUrl}/?ref=${code}`,
        invited: (await db.one('SELECT COUNT(*) AS n FROM users WHERE referred_by = $1', [user.id])).n,
        totals,
        commissions,
      }
    },
  }
}

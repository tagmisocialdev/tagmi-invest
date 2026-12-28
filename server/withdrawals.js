import { MIN_WITHDRAWAL_MINOR, formatMoney } from '../shared/offering.js'
import { cleanName } from './auth.js'
import { lockStock } from './db.js'
import { HttpError } from './errors.js'
import { LEDGER } from './referrals.js'

function cleanBank(value) {
  const bank = String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ')
  if (!/^[\p{L}\d .,'’&()-]{2,60}$/u.test(bank)) throw new HttpError(400, 'Enter the name of your bank.')
  return bank
}

/** Requests to be paid referral earnings. TagMi sends the money by bank transfer and then marks the request paid. */
export function createWithdrawals({ db, config, mailer, referrals, twoFactor }) {
  return {
    async request(user, body) {
      if (!config.referralsEnabled) throw new HttpError(404, 'The referral programme is not open.')
      if (!user.twoFactor) throw new HttpError(403, 'Turn on Google Authenticator before you withdraw.')
      const { currency, amountMinor } = body
      if (!Object.hasOwn(MIN_WITHDRAWAL_MINOR, String(currency))) throw new HttpError(400, 'Choose a supported currency.')
      const minimum = MIN_WITHDRAWAL_MINOR[currency]
      if (!Number.isSafeInteger(amountMinor) || amountMinor < minimum) {
        throw new HttpError(400, `The smallest withdrawal is ${formatMoney(minimum, currency)}.`)
      }
      const bank = cleanBank(body.bankName)
      const accountNumber = String(body.accountNumber ?? '').replace(/\s/g, '')
      if (!/^\d{10}$/.test(accountNumber)) throw new HttpError(400, 'Enter the 10-digit account number.')
      const accountName = cleanName(body.accountName)

      const check = async q => {
        const open = await q.one("SELECT id FROM withdrawals WHERE user_id = $1 AND currency = $2 AND status = 'requested'", [user.id, currency])
        if (open) throw new HttpError(409, `You already have a ${currency} withdrawal on its way. Wait until it is paid.`)
        await referrals.requireBalance(q, user.id, currency, amountMinor)
      }
      // Checked before the code too, so a request that can't succeed doesn't use the code up.
      await check(db)
      await twoFactor.verify(user.id, body.code)
      await db.transaction(async tx => {
        await lockStock(tx)
        await check(tx)
        await tx.run(
          `INSERT INTO withdrawals (user_id, currency, amount_minor, bank_name, account_number, account_name, status, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'requested', $7, $7)`,
          [user.id, currency, amountMinor, bank, accountNumber, accountName, Date.now()],
        )
      })
      const amount = formatMoney(amountMinor, currency)
      mailer.sendNotice(user, `Withdrawal of ${amount} requested`,
        `We received your request to withdraw ${amount} to ${bank}, account ending ${accountNumber.slice(-4)}. If this was not you, contact us right away.`)
      if (config.supportEmail) {
        mailer.sendNotice({ name: 'team', email: config.supportEmail }, `Withdrawal of ${amount} to pay`,
          `An investor asked to withdraw referral earnings. See the details at ${config.appUrl}/admin`)
      }
    },

    /** For admins only: includes full bank details. Everything still open, then the latest that were dealt with. */
    async list() {
      return db.query(
        `SELECT w.id, w.status, u.name AS investor, u.email, w.currency, w.amount_minor AS "amountMinor", w.bank_name AS "bankName",
           w.account_number AS "accountNumber", w.account_name AS "accountName", w.note, w.created_at AS "createdAt", w.updated_at AS "updatedAt",
           a.name AS "handledBy",
           (SELECT SUM(l.amount_minor) FROM (${LEDGER}) l WHERE l.user_id = w.user_id AND l.currency = w.currency)::BIGINT AS "balanceMinor"
         FROM withdrawals w JOIN users u ON u.id = w.user_id LEFT JOIN users a ON a.id = w.handled_by
         ORDER BY w.status = 'requested' DESC, CASE WHEN w.status = 'requested' THEN w.id END, w.updated_at DESC LIMIT 200`,
      )
    },

    async close(admin, id, body) {
      const { status } = body
      if (status !== 'paid' && status !== 'rejected') throw new HttpError(400, 'Choose paid or rejected.')
      const note = status === 'rejected' ? String(body.note ?? '').trim() : null
      if (note !== null && (note.length < 3 || note.length > 200)) throw new HttpError(400, 'Give the investor a reason, up to 200 characters.')
      if (!/^\d{1,9}$/.test(id) || !(await closeWithdrawal(db, Number(id), status, note, admin.id))) {
        throw new HttpError(409, 'This withdrawal was already dealt with. Refresh the page.')
      }
      const withdrawal = await db.one('SELECT w.*, u.name, u.email FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE w.id = $1', [Number(id)])
      const amount = formatMoney(withdrawal.amount_minor, withdrawal.currency)
      if (status === 'paid') {
        mailer.sendNotice(withdrawal, `Your withdrawal of ${amount} was sent`,
          `We sent ${amount} to ${withdrawal.bank_name}, account ending ${withdrawal.account_number.slice(-4)}.`)
      } else {
        mailer.sendNotice(withdrawal, `Your withdrawal of ${amount} was not sent`,
          `The money is back in your TagMi earnings. Reason: ${note}`)
      }
    },
  }
}

/** Closes a request that is still open. Returns false when there is no such request. */
export async function closeWithdrawal(db, id, status, note = null, adminId = null) {
  return await db.run(
    "UPDATE withdrawals SET status = $1, note = $2, updated_at = $3, handled_by = $5 WHERE id = $4 AND status = 'requested'",
    [status, note, Date.now(), id, adminId],
  ) > 0
}

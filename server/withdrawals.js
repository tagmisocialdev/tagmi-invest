import { MIN_WITHDRAWAL_MINOR, formatMoney } from '../shared/offering.js'
import { cleanName } from './auth.js'
import { lockStock } from './db.js'
import { HttpError } from './errors.js'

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
          'An investor asked to withdraw referral earnings. Run "npm run -s withdrawals" to see the details.')
      }
    },
  }
}

/** Closes a request that is still open. Returns false when there is no such request. */
export async function closeWithdrawal(db, id, status, note = null) {
  return await db.run(
    "UPDATE withdrawals SET status = $1, note = $2, updated_at = $3 WHERE id = $4 AND status = 'requested'",
    [status, note, Date.now(), id],
  ) > 0
}

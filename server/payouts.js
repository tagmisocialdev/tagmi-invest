// Lists referral withdrawals as CSV. With --paid ID, marks one as sent.
// With --reject ID "REASON", returns the money to the investor's balance and shows them the reason.
import { loadConfig } from './config.js'
import { printCsv } from './csv.js'
import { openDatabase } from './db.js'
import { LEDGER } from './referrals.js'
import { closeWithdrawal } from './withdrawals.js'

const db = await openDatabase(loadConfig().database)
const [action, id, reason] = process.argv.slice(2)

if (!action) {
  // Spaces keep a spreadsheet from dropping an account number's leading zero.
  printCsv(await db.query(`SELECT w.id, w.status, u.name AS investor, u.email, w.currency, w.amount_minor / 100.0 AS amount, w.bank_name,
      regexp_replace(w.account_number, '(...)(...)(....)', '\\1 \\2 \\3') AS account_number, w.account_name,
      (SELECT SUM(l.amount_minor) / 100.0 FROM (${LEDGER}) l WHERE l.user_id = w.user_id AND l.currency = w.currency) AS balance_left,
      to_char(to_timestamp(w.created_at / 1000.0) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS requested_utc, w.note
    FROM withdrawals w JOIN users u ON u.id = w.user_id ORDER BY w.status = 'requested' DESC, w.id`))
} else if (/^\d{1,9}$/.test(id ?? '') && (action === '--paid' ? !reason : action === '--reject' && reason?.trim())) {
  const status = action === '--paid' ? 'paid' : 'rejected'
  if (await closeWithdrawal(db, Number(id), status, reason?.trim())) console.log(`Withdrawal ${id} is now ${status}.`)
  else {
    console.error(`Withdrawal ${id} is not waiting to be paid.`)
    process.exitCode = 1
  }
} else {
  console.error('Use --paid ID or --reject ID "REASON".')
  process.exitCode = 1
}
await db.close()

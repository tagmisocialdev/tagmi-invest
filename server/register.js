// Prints the shareholder register as CSV: everyone who bought. With --allocations, the equity given by admins,
// or with --review the payments that need a person.
import { loadConfig } from './config.js'
import { printCsv } from './csv.js'
import { openDatabase } from './db.js'

const utc = column => `to_char(to_timestamp(${column} / 1000.0) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`
const db = await openDatabase(loadConfig().database)
printCsv(await db.query(process.argv.includes('--allocations')
  ? `SELECT a.id, u.name AS holder, u.email, a.units, a.reason, by.name AS added_by, ${utc('a.created_at')} AS added_utc,
      ${utc('a.removed_at')} AS removed_utc, a.remove_reason
     FROM allocations a JOIN users u ON u.id = a.user_id JOIN users by ON by.id = a.added_by ORDER BY a.id`
  : process.argv.includes('--review')
  ? `SELECT o.tx_ref, o.flw_transaction_id, o.review_reason, o.units, o.currency, o.amount_minor / 100.0 AS amount,
      u.name, u.email, ${utc('o.settled_at')} AS received_utc
     FROM orders o JOIN users u ON u.id = o.user_id WHERE o.status = 'review' ORDER BY o.settled_at`
  : `SELECT c.number AS certificate, c.holder_name, o.address, u.email, c.units, o.currency, o.amount_minor / 100.0 AS amount,
      CASE WHEN o.paid_with_earnings THEN 'referral earnings' ELSE 'flutterwave' END AS paid_with, o.flw_transaction_id, ${utc('c.issued_at')} AS issued_utc, c.is_test, o.agreement_version
     FROM certificates c JOIN users u ON u.id = c.user_id JOIN orders o ON o.tx_ref = c.tx_ref ORDER BY c.number`))
await db.close()

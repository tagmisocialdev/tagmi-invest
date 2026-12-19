// Lists referral commissions as CSV. With --paid REFERENCE or --void REFERENCE, updates one.
import { loadConfig } from './config.js'
import { printCsv } from './csv.js'
import { openDatabase } from './db.js'

const db = await openDatabase(loadConfig().database)
const [action, txRef] = process.argv.slice(2)

if (!action) {
  printCsv(await db.query(`SELECT c.tx_ref AS reference, c.status, r.name AS referrer, r.email AS referrer_email,
      b.email AS buyer_email, c.currency, o.amount_minor / 100.0 AS purchase, c.amount_minor / 100.0 AS commission,
      to_char(to_timestamp(c.created_at / 1000.0) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS earned_utc, cert.is_test
    FROM commissions c JOIN orders o ON o.tx_ref = c.tx_ref JOIN certificates cert ON cert.tx_ref = c.tx_ref
    JOIN users r ON r.id = c.referrer_id JOIN users b ON b.id = o.user_id ORDER BY c.created_at`))
} else if (!['--paid', '--void'].includes(action) || !txRef) {
  console.error('Use --paid REFERENCE or --void REFERENCE.')
  process.exitCode = 1
} else {
  const previous = (await db.one('SELECT status FROM commissions WHERE tx_ref = $1', [txRef]))?.status
  const next = action.slice(2)
  // A refund can arrive after the commission went out, but a paid or void one can't be paid again.
  const allowed = previous === 'due' || (previous === 'paid' && next === 'void')
  if (!allowed) {
    console.error(previous ? `That commission is already ${previous}.` : 'No commission has that reference.')
    process.exitCode = 1
  } else {
    await db.run('UPDATE commissions SET status = $1, updated_at = $2 WHERE tx_ref = $3', [next, Date.now(), txRef])
    console.log(`Commission ${txRef} is now ${next}.`)
    if (previous === 'paid') console.log('It had already been paid out, so recover the money from the referrer.')
  }
}
await db.close()

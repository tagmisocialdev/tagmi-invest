// Lists referral commissions as CSV. Referrers are paid through withdrawals (see payouts.js).
// With --void REFERENCE, cancels every level's commission on a refunded purchase.
import { loadConfig } from './config.js'
import { printCsv } from './csv.js'
import { openDatabase } from './db.js'
import { LEDGER } from './referrals.js'

const db = await openDatabase(loadConfig().database)
const [action, txRef, extra] = process.argv.slice(2)

function fail(message) {
  console.error(message)
  process.exitCode = 1
}

async function voidAll() {
  // Read and change together, so one paid out in between is still reported below.
  const before = await db.transaction(async tx => {
    const rows = await tx.query("SELECT level, status, referrer_id, currency FROM commissions WHERE tx_ref = $1 AND status <> 'void' ORDER BY level FOR UPDATE", [txRef])
    await tx.run("UPDATE commissions SET status = 'void', updated_at = $1 WHERE tx_ref = $2 AND status <> 'void'", [Date.now(), txRef])
    return rows
  })
  if (!before.length) return fail('No commission with that reference is due or paid.')
  console.log(`Voided on ${txRef}: level ${before.map(row => row.level).join(', ')}.`)
  const paid = before.filter(row => row.status === 'paid').map(row => row.level)
  if (paid.length) console.log(`Already paid out, so recover the money: level ${paid.join(', ')}.`)
  for (const { level, referrer_id: id, currency } of before) {
    const { n } = await db.one(`SELECT COALESCE(SUM(amount_minor), 0)::BIGINT AS n FROM (${LEDGER}) l WHERE user_id = $1 AND currency = $2`, [id, currency])
    if (n < 0) console.log(`Level ${level} had already used or asked to withdraw it: their balance is ${currency} ${n / 100}. Check their withdrawals before paying any.`)
  }
}

if (!action) {
  printCsv(await db.query(`SELECT c.tx_ref AS reference, c.level, c.status, r.name AS referrer, r.email AS referrer_email,
      b.email AS buyer_email, c.currency, o.amount_minor / 100.0 AS purchase, c.amount_minor / 100.0 AS commission,
      to_char(to_timestamp(c.created_at / 1000.0) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS earned_utc, cert.is_test
    FROM commissions c JOIN orders o ON o.tx_ref = c.tx_ref JOIN certificates cert ON cert.tx_ref = c.tx_ref
    JOIN users r ON r.id = c.referrer_id JOIN users b ON b.id = o.user_id ORDER BY c.created_at, c.tx_ref, c.level`))
} else if (action === '--void' && txRef && extra === undefined) {
  await voidAll()
} else {
  fail('Use --void REFERENCE.')
}
await db.close()

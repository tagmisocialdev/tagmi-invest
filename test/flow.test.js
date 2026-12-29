import assert from 'node:assert/strict'
import { after, before, beforeEach, mock, test } from 'node:test'
import { PDFDocument, PDFName } from 'pdf-lib'
import { createAgreements } from '../server/agreements.js'
import { createApp } from '../server/app.js'
import { AGREEMENT_FIELDS } from '../server/certificate/agreement.js'
import { loadConfig } from '../server/config.js'
import { migrate, openDatabase } from '../server/db.js'
import { currentStep, toBase32, totpCode } from '../server/totp.js'
import { closeWithdrawal } from '../server/withdrawals.js'
import { createFakeFlutterwave } from './fake-flutterwave.js'

const HASH = 'webhook-secret'
const fake = createFakeFlutterwave()
let fakeUrl
let db
let orders
let server
let base

const listen = target => new Promise(resolve => {
  const instance = target.listen(0, '127.0.0.1', () => resolve(instance))
})

async function start(overrides = {}) {
  server?.close()
  // TEST_DATABASE_URL runs the suite on a real PostgreSQL server. Its tables are emptied first.
  await db.exec('TRUNCATE users, sessions, password_resets, orders, certificates, commissions, rate_limits, agreements, withdrawals, recovery_codes, allocations RESTART IDENTITY CASCADE')
  const config = loadConfig({
    FLW_SECRET_KEY: 'key', FLW_WEBHOOK_HASH: HASH, FLW_BASE_URL: fakeUrl, USD_NGN_RATE: '1500', FIRST_CERTIFICATE_NUMBER: '15', ...overrides,
  })
  const created = createApp({ config, db })
  orders = created.orders
  server = await listen(created.app)
  base = `http://127.0.0.1:${server.address().port}/api`
}

before(async () => {
  db = await openDatabase(process.env.TEST_DATABASE_URL ?? '')
  await migrate(db)
  console.error = () => {}
  console.log = () => {}
  await listen(fake.server)
  fakeUrl = `http://127.0.0.1:${fake.server.address().port}`
})
beforeEach(() => {
  // Fixed so these tests don't depend on the price schedule.
  mock.timers.reset()
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T22:50:00Z') })
  return start()
})
after(async () => { server.close(); fake.server.close(); await db.close() })

function client() {
  let cookie = ''
  return async (method, path, body, headers = {}) => {
    const response = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', cookie, ...headers }, body: body && JSON.stringify(body),
    })
    const set = response.headers.getSetCookie()[0]
    if (set) cookie = set.split(';')[0]
    const json = /json/.test(response.headers.get('content-type'))
    return { status: response.status, body: json ? await response.json() : Buffer.from(await response.arrayBuffer()) }
  }
}

let people = 0
async function investor(name = 'Ada Obi', referralCode) {
  const call = client()
  const email = `person${people++}@example.com`
  assert.equal((await call('POST', '/register', { name, email, password: 'long-enough-pw', referralCode })).status, 201)
  call.email = email
  return call
}

/** Gives someone a past purchase, which is what makes their referral code work, without paying any commission. */
async function hasBought(call) {
  await db.run(
    `INSERT INTO orders (tx_ref, user_id, holder_name, units, price_usd_cents, currency, amount_minor, status, held_until, created_at)
     SELECT 'past-' || id, id, name, 1, 500, 'USD', 500, 'paid', 0, 1 FROM users WHERE email = $1`,
    [call.email],
  )
  return call
}

const order = (units, extra = {}) => ({
  units, currency: 'USD', holderName: 'Ada Obi', accepted: true, expectedAmountMinor: units * 500, ...extra,
})
async function buy(call, units, extra) {
  const { status, body } = await call('POST', '/orders', order(units, extra))
  assert.equal(status, 201, body.error)
  return body.txRef
}
const webhook = (data, hash = HASH) => client()('POST', '/webhooks/flutterwave', { event: 'charge.completed', data }, { 'verif-hash': hash })

test('a verified payment issues one certificate, however often it is reported', async () => {
  const ada = await investor()
  const txRef = await buy(ada, 10)
  assert.equal((await ada('POST', `/orders/${txRef}/check`)).body.order.status, 'pending')

  const payment = fake.pay(txRef)
  const results = await Promise.all([
    webhook(payment), webhook(payment), ada('POST', `/orders/${txRef}/check`, { transactionId: payment.id }),
  ])
  assert.deepEqual(results.map(r => r.status), [200, 200, 200])

  const { body } = await ada('GET', '/dashboard')
  assert.equal(body.units, 10)
  assert.equal(body.investedUsdCents, 5_000)
  assert.deepEqual(body.certificates.map(c => [c.number, c.holderName, c.units]), [[15, 'Ada Obi', 10]])
  assert.equal((await ada('GET', '/certificates/15.pdf')).body.subarray(0, 5).toString(), '%PDF-')
  assert.equal((await ada('GET', '/certificates/15.png')).body.subarray(1, 4).toString(), 'PNG')
})

test('certificates and orders are private to their owner', async () => {
  const ada = await investor()
  const txRef = await buy(ada, 1)
  await webhook(fake.pay(txRef))
  const eve = await investor('Eve')
  assert.equal((await eve('GET', '/certificates/15.pdf')).status, 404)
  assert.equal((await eve('POST', `/orders/${txRef}/check`)).status, 404)
  assert.equal((await client()('GET', '/certificates/15.pdf')).status, 401)
})

test('a webhook in the older Flutterwave format confirms the payment too', async () => {
  const ada = await investor()
  const { tx_ref: txRef, ...payment } = fake.pay(await buy(ada, 2))
  const send = hash => client()('POST', '/webhooks/flutterwave', { ...payment, txRef, 'event.type': 'CARD_TRANSACTION' }, { 'verif-hash': hash })
  assert.equal((await send('wrong')).status, 401)
  assert.equal((await ada('GET', '/dashboard')).body.units, 0)
  assert.equal((await send(HASH)).status, 200)
  assert.equal((await ada('GET', '/dashboard')).body.units, 2)
})

test('forged webhooks are rejected, and a genuine one cannot claim an unpaid order', async () => {
  const ada = await investor()
  const txRef = await buy(ada, 5)
  const claim = { id: 999999, tx_ref: txRef, status: 'successful', amount: 25, currency: 'USD' }
  assert.equal((await webhook(claim, 'wrong')).status, 401)
  assert.equal((await webhook(claim)).status, 200)
  assert.equal((await ada('GET', '/dashboard')).body.units, 0)
})

test("another order's payment cannot be reused", async () => {
  const ada = await investor()
  const cheap = await buy(ada, 1)
  const payment = fake.pay(cheap)
  const big = await buy(ada, 1000)
  assert.equal((await ada('POST', `/orders/${big}/check`, { transactionId: payment.id })).status, 400)
  assert.equal((await ada('GET', '/dashboard')).body.units, 0)
})

test('underpayment and wrong currency go to review without a certificate', async () => {
  for (const overrides of [{ amount: 49.99 }, { currency: 'NGN' }]) {
    const ada = await investor()
    const txRef = await buy(ada, 10)
    await webhook(fake.pay(txRef, overrides))
    const { body } = await ada('GET', '/dashboard')
    assert.equal(body.orders[0].status, 'review')
    assert.equal(body.certificates.length, 0)
  }
})

test('a failed attempt does not close the order', async () => {
  const ada = await investor()
  const txRef = await buy(ada, 2)
  await webhook(fake.pay(txRef, { status: 'failed' }))
  assert.equal((await ada('GET', '/dashboard')).body.orders[0].status, 'pending')
  await webhook(fake.pay(txRef))
  assert.equal((await ada('GET', '/dashboard')).body.units, 2)
})

test('the round cannot be oversold, and a late payment is flagged for a refund', async () => {
  await start({ UNITS_SOLD_OFFLINE: '149990' })
  const ada = await investor()
  const bola = await investor('Bola')
  const late = await buy(ada, 10)
  const blocked = await bola('POST', '/orders', order(1))
  assert.equal(blocked.status, 409)

  await db.run('UPDATE orders SET held_until = 0')
  const quick = await buy(bola, 10)
  await webhook(fake.pay(quick))
  await webhook(fake.pay(late))
  assert.equal((await bola('GET', '/dashboard')).body.units, 10)
  assert.equal((await ada('GET', '/dashboard')).body.orders[0].status, 'review')
  assert.equal((await client()('GET', '/offering')).body.unitsAvailable, 0)
})

test('an unpaid order can only be resumed while units remain', async () => {
  await start({ UNITS_SOLD_OFFLINE: '149990' })
  const ada = await investor()
  const first = await buy(ada, 10)
  assert.equal((await ada('POST', `/orders/${first}/resume`)).status, 200)
  await db.run('UPDATE orders SET held_until = 0')
  const bola = await investor('Bola')
  await buy(bola, 5)
  assert.equal((await ada('POST', `/orders/${first}/resume`)).status, 409)
})

test('the server sets the price and validates the order', async () => {
  const ada = await investor()
  const bad = [
    order(10, { expectedAmountMinor: 1 }), order(0), order(1.5), order('10'), order(10_001),
    order(1, { currency: 'EUR' }), order(1, { currency: 'constructor' }), order(1, { accepted: false }), order(1, { holderName: '<>' }),
  ]
  for (const body of bad) assert.ok([400, 409].includes((await ada('POST', '/orders', body)).status), JSON.stringify(body))
  const txRef = await buy(ada, 2, { currency: 'NGN', expectedAmountMinor: 1_500_000 })
  assert.equal(fake.pay(txRef).amount, 15_000)
})

test('reconciliation finds payments with no webhook and expires old orders', async () => {
  const ada = await investor()
  const paid = await buy(ada, 3)
  const abandoned = await buy(ada, 4)
  fake.pay(paid)
  await db.run('UPDATE orders SET created_at = 0')
  await orders.reconcile()
  const { body } = await ada('GET', '/dashboard')
  const status = Object.fromEntries(body.orders.map(o => [o.txRef, o.status]))
  assert.equal(status[paid], 'paid')
  assert.equal(status[abandoned], 'expired')
  assert.ok(fake.disabled.has(abandoned))
})

test('an unpaid order can be cancelled, which frees its units and closes its checkout', async () => {
  await start({ UNITS_SOLD_OFFLINE: '149990' })
  const ada = await investor()
  const txRef = await buy(ada, 10)
  assert.equal((await client()('GET', '/offering')).body.unitsAvailable, 0)
  const { status, body } = await ada('POST', `/orders/${txRef}/cancel`)
  assert.equal(status, 200)
  assert.equal(body.order.status, 'cancelled')
  assert.ok(fake.disabled.has(txRef))
  assert.equal((await client()('GET', '/offering')).body.unitsAvailable, 10)
  assert.equal((await ada('POST', `/orders/${txRef}/cancel`)).status, 200) // a double click
  assert.equal((await ada('POST', `/orders/${txRef}/resume`)).status, 409)
  assert.equal((await client()('GET', '/offering')).body.unitsAvailable, 10)
})

test('only the owner, on this site, can cancel an order', async () => {
  const ada = await investor()
  const eve = await investor('Eve')
  const txRef = await buy(ada, 1)
  assert.equal((await client()('POST', `/orders/${txRef}/cancel`)).status, 401)
  assert.equal((await eve('POST', `/orders/${txRef}/cancel`)).status, 404)
  assert.equal((await ada('POST', `/orders/${txRef}/cancel`, {}, { origin: 'https://evil.example' })).status, 403)
  assert.equal((await ada('GET', '/dashboard')).body.orders[0].status, 'pending')
  assert.ok(!fake.disabled.has(txRef))
})

test('a paid order cannot be cancelled, even when the payment lands during the cancellation', async t => {
  t.after(() => { fake.hooks.onDisable = null })
  const ada = await investor()
  const reported = await buy(ada, 1)
  await webhook(fake.pay(reported))
  assert.equal((await ada('POST', `/orders/${reported}/cancel`)).status, 409)

  const unreported = await buy(ada, 2)
  fake.pay(unreported)
  assert.equal((await ada('POST', `/orders/${unreported}/cancel`)).body.order.status, 'paid')

  const meanwhile = await buy(ada, 3)
  fake.hooks.onDisable = txRef => { fake.pay(txRef) }
  assert.equal((await ada('POST', `/orders/${meanwhile}/cancel`)).body.order.status, 'paid')
  assert.equal((await ada('GET', '/dashboard')).body.units, 6)
})

test('nothing is cancelled while a payment is processing or Flutterwave cannot close the checkout', async t => {
  t.after(() => { fake.hooks.onDisable = null })
  const ada = await investor()
  const processing = await buy(ada, 1)
  fake.pay(processing, { status: 'pending' })
  assert.equal((await ada('POST', `/orders/${processing}/cancel`)).status, 409)
  const unreachable = await buy(ada, 1)
  fake.hooks.onDisable = () => false
  assert.equal((await ada('POST', `/orders/${unreachable}/cancel`)).status, 502)
  assert.deepEqual((await ada('GET', '/dashboard')).body.orders.map(o => o.status), ['pending', 'pending'])
})

test('money that arrives after cancelling goes to review, with no units at the old price', async () => {
  const ada = await investor()
  const first = await buy(ada, 5)
  const second = await buy(ada, 5)
  for (const txRef of [first, second]) await ada('POST', `/orders/${txRef}/cancel`)
  await webhook(fake.pay(first))
  fake.pay(second) // its webhook never arrives
  await db.run('UPDATE orders SET created_at = created_at - 600000')
  await orders.reconcile()
  const { body } = await ada('GET', '/dashboard')
  assert.deepEqual(body.orders.map(o => o.status), ['review', 'review'])
  assert.equal(body.units, 0)
  assert.equal(body.certificates.length, 0)
})

test('cancelling is limited per account', async () => {
  const ada = await investor()
  const txRef = await buy(ada, 1)
  const statuses = []
  for (let i = 0; i < 21; i++) statuses.push((await ada('POST', `/orders/${txRef}/cancel`)).status)
  assert.deepEqual([statuses[19], statuses[20]], [200, 429])
  const bola = await investor('Bola')
  assert.equal((await bola('POST', `/orders/${await buy(bola, 1)}/cancel`)).status, 200)
})

test('a database from before cancelling is upgraded', async () => {
  const old = await openDatabase('')
  await migrate(old)
  await old.exec(`ALTER TABLE orders DROP CONSTRAINT orders_status_check,
      ADD CONSTRAINT orders_status_check CHECK (status IN ('pending','paid','review','expired','failed'));
    INSERT INTO users (email, name, password_hash, referral_code, created_at) VALUES ('a@example.com', 'A', 'x', 'AAAA', 1);
    INSERT INTO orders (tx_ref, user_id, holder_name, units, price_usd_cents, currency, amount_minor, status, held_until, created_at)
      VALUES ('t1', 1, 'A', 1, 500, 'USD', 500, 'pending', 0, 1);`)
  await assert.rejects(old.run("UPDATE orders SET status = 'cancelled'"))
  await migrate(old)
  await migrate(old)
  assert.equal(await old.run("UPDATE orders SET status = 'cancelled'"), 1)
  await assert.rejects(old.run("UPDATE orders SET status = 'nonsense'"))
  await old.close()
})

async function agreementPdf(pages, fields = []) {
  const pdf = await PDFDocument.create()
  for (let i = 0; i < pages; i++) pdf.addPage()
  for (const name of fields) pdf.getForm().createTextField(name).addToPage(pdf.getPage(0), { x: 50, y: 500, width: 90, height: 80 })
  return Buffer.from(await pdf.save())
}
const pageCount = async bytes => (await PDFDocument.load(bytes)).getPageCount()
const ADDRESS = '12 Ọba Akran Avenue, Ikeja, Lagos, Nigeria'

test('with no agreement switched on, checkout does not ask for one', async () => {
  await createAgreements(db).add('v1', await agreementPdf(2)) // added but off
  const ada = await investor()
  assert.equal((await ada('GET', '/offering')).body.agreement, null)
  await webhook(fake.pay(await buy(ada, 1)))
  assert.equal((await ada('GET', '/dashboard')).body.certificates[0].hasAgreement, false)
  assert.equal((await ada('GET', '/agreements/current.pdf')).status, 404)
  assert.equal((await ada('GET', '/agreements/15.pdf')).status, 404)
})

test('buyers accept the current agreement before paying and keep the version they accepted', async () => {
  const agreements = createAgreements(db)
  await agreements.add('v1', await agreementPdf(2))
  await agreements.activate('v1')
  const ada = await investor()
  assert.deepEqual((await ada('GET', '/offering')).body.agreement, { version: 'v1' })
  assert.equal(await pageCount((await ada('GET', '/agreements/current.pdf')).body), 2)
  assert.equal((await client()('GET', '/agreements/current.pdf')).status, 401)

  assert.equal((await ada('POST', '/orders', order(1))).status, 409)
  assert.equal((await ada('POST', '/orders', order(1, { address: ADDRESS, agreementVersion: 'v0' }))).status, 409)
  for (const address of [undefined, 'short', '<script>alert(1)</script>', 'x'.repeat(201)]) {
    assert.equal((await ada('POST', '/orders', order(1, { address, agreementVersion: 'v1' }))).status, 400)
  }
  const txRef = await buy(ada, 1, { address: ADDRESS, agreementVersion: 'v1' })
  assert.equal((await ada('GET', '/agreements/15.pdf')).status, 404) // not paid yet

  await agreements.add('v2', await agreementPdf(5))
  await agreements.activate('v2')
  await webhook(fake.pay(txRef))
  assert.equal((await ada('GET', '/dashboard')).body.certificates[0].hasAgreement, true)
  assert.equal(await pageCount((await ada('GET', '/agreements/15.pdf')).body), 3) // v1 and the record page
  const eve = await investor('Eve')
  assert.equal((await eve('GET', '/agreements/15.pdf')).status, 404)
  assert.equal((await eve('POST', '/orders', order(1, { address: ADDRESS, agreementVersion: 'v1' }))).status, 409)
})

test('the gaps in an agreement are filled in for the investor', async () => {
  const agreements = createAgreements(db)
  await assert.rejects(agreements.add('v1', await agreementPdf(1, ['investor_nam'])), /can't be filled: investor_nam/)
  const fields = Object.keys(AGREEMENT_FIELDS)
  assert.deepEqual(await agreements.add('v1', await agreementPdf(1, fields)), fields)
  await agreements.activate('v1')
  const ada = await investor()
  await webhook(fake.pay(await buy(ada, 3, { address: ADDRESS, agreementVersion: 'v1' })))
  const pdf = await PDFDocument.load((await ada('GET', '/agreements/15.pdf')).body)
  assert.equal(pdf.getPageCount(), 2)
  assert.equal(pdf.getForm().getFields().length, 0)
  assert.equal(pdf.getPage(0).node.Resources().lookup(PDFName.of('XObject')).keys().length, fields.length)
})

test('an agreement version cannot be replaced, and only real PDFs are accepted', async () => {
  const agreements = createAgreements(db)
  const first = await agreementPdf(1)
  await agreements.add('v1', first)
  await assert.rejects(agreements.add('v1', await agreementPdf(2)), /already exists/)
  await assert.rejects(agreements.add('v2', Buffer.from('not a pdf')), /not a PDF/)
  await agreements.activate('v1')
  await assert.rejects(agreements.activate('missing'), /no version/)
  assert.deepEqual(await agreements.current(), { version: 'v1' }) // a failed switch changes nothing
  await agreements.activate(null)
  assert.equal(await agreements.current(), null)
  assert.deepEqual(Buffer.from((await agreements.find('v1')).pdf), first)
})

test('log in, log out, reset password and cross-site protection', async () => {
  const ada = await investor()
  let link
  console.log = text => { link = /reset-password#(\S+)/.exec(text)?.[1] ?? link }
  assert.equal((await ada('POST', '/forgot-password', { email: ada.email })).status, 200)
  assert.equal((await ada('POST', '/forgot-password', { email: 'nobody@example.com' })).status, 200)
  console.log = () => {}
  const reset = { token: link, password: 'a-brand-new-password' }
  assert.equal((await ada('POST', '/reset-password', reset)).status, 200)
  assert.equal((await ada('POST', '/reset-password', reset)).status, 400)
  assert.equal((await ada('GET', '/dashboard')).status, 401)
  assert.equal((await ada('POST', '/login', { email: ada.email, password: 'long-enough-pw' })).status, 401)
  assert.equal((await ada('POST', '/login', { email: ada.email, password: reset.password })).status, 200)
  assert.equal((await ada('POST', '/orders', order(1), { origin: 'https://evil.example' })).status, 403)
  await ada('POST', '/logout')
  assert.equal((await ada('GET', '/dashboard')).status, 401)
})

test('referrers earn 10%, 7% and 3% over three levels, and nobody above that earns', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  const referrals = async call => (await call('GET', '/referrals')).body
  const line = [await hasBought(await investor('Ada Obi'))]
  for (const name of ['Bola', 'Chi', 'Dayo', 'Efe']) {
    line.push(await hasBought(await investor(name, (await referrals(line.at(-1))).code.toLowerCase())))
  }
  const [ada, bola, chi, dayo, efe] = line
  const due = () => Promise.all(line.map(async call => (await referrals(call)).balances))

  const first = await buy(efe, 20) // $100
  assert.deepEqual((await referrals(dayo)).commissions, [])
  const payment = fake.pay(first)
  await Promise.all([webhook(payment), webhook(payment)])
  assert.deepEqual(await due(), [{}, { USD: 300 }, { USD: 700 }, { USD: 1_000 }, {}])

  await webhook(fake.pay(await buy(bola, 2, { currency: 'NGN', expectedAmountMinor: 1_500_000 })))
  await webhook(fake.pay(await buy(chi, 10), { amount: 1 })) // underpaid
  await webhook(fake.pay(await buy(ada, 5))) // nobody above
  assert.deepEqual(await due(), [{ NGN: 150_000 }, { USD: 300 }, { USD: 700 }, { USD: 1_000 }, {}])

  const top = await referrals(ada)
  assert.deepEqual(top.invited, [1, 1, 1])
  assert.deepEqual((await referrals(dayo)).invited, [1, 0, 0])
  assert.deepEqual(top.commissions.map(c => c.level), [1])
  assert.doesNotMatch(JSON.stringify(await referrals(bola)), /Chi|Dayo|Efe/)

  await db.run("UPDATE commissions SET status = 'void' WHERE tx_ref = $1", [first])
  assert.deepEqual(await due(), [{ NGN: 150_000 }, {}, {}, {}, {}])
  const unknown = { name: 'Dan', email: 'dan@example.com', password: 'long-enough-pw', referralCode: 'NOPE' }
  assert.equal((await client()('POST', '/register', unknown)).status, 400)
})

test('a database from before the levels is upgraded without changing what is owed', async () => {
  const old = await openDatabase('')
  await migrate(old)
  await old.exec(`DROP TABLE commissions;
    CREATE TABLE commissions (tx_ref TEXT PRIMARY KEY REFERENCES orders(tx_ref), referrer_id BIGINT NOT NULL REFERENCES users(id),
      currency TEXT NOT NULL, amount_minor BIGINT NOT NULL, status TEXT NOT NULL, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL);
    INSERT INTO users (email, name, password_hash, referral_code, created_at) VALUES ('a@example.com', 'A', 'x', 'AAAA', 1);
    INSERT INTO orders (tx_ref, user_id, holder_name, units, price_usd_cents, currency, amount_minor, status, held_until, created_at)
      VALUES ('t1', 1, 'A', 1, 500, 'USD', 500, 'paid', 0, 1);
    INSERT INTO commissions VALUES ('t1', 1, 'USD', 90, 'due', 1, 1);`)
  await migrate(old)
  await migrate(old)
  await old.run("INSERT INTO commissions VALUES ('t1', 1, 'USD', 35, 'due', 1, 1, 2)")
  assert.deepEqual(await old.query('SELECT level, amount_minor AS amount FROM commissions ORDER BY level'), [{ level: 1, amount: 90 }, { level: 2, amount: 35 }])
  await old.close()
})

test('nothing is tracked while the referral programme is off', async () => {
  const ada = await investor()
  assert.equal((await ada('GET', '/referrals')).status, 404)
  const { referral_code: code } = await db.one('SELECT referral_code FROM users')
  const bola = await investor('Bola', code)
  await webhook(fake.pay(await buy(bola, 2)))
  assert.equal((await db.one('SELECT COUNT(*) AS n FROM commissions')).n, 0)
  assert.equal((await db.one('SELECT COUNT(referred_by) AS n FROM users')).n, 0)
})

const PASSWORD = 'long-enough-pw'
const codeFor = (secret, offset = 0) => totpCode(secret, currentStep() + offset)
const nextCode = () => mock.timers.setTime(Date.now() + 30_000)

/** Turns Google Authenticator on and moves to the next code, since the one used to confirm is spent. */
async function protect(call) {
  const { body: { secret } } = await call('POST', '/authenticator/setup', { password: PASSWORD })
  const enabled = await call('POST', '/authenticator/enable', { code: codeFor(secret) })
  assert.equal(enabled.status, 200, enabled.body.error)
  nextCode()
  return { secret, recoveryCodes: enabled.body.recoveryCodes }
}

/** Someone with this much commission in US cents, earned from one purchase. */
async function earner(usdCents) {
  const ada = await hasBought(await investor())
  const bola = await investor('Bola', (await ada('GET', '/referrals')).body.code)
  await webhook(fake.pay(await buy(bola, usdCents / 50)))
  assert.deepEqual(await balances(ada), { USD: usdCents })
  return ada
}
const balances = async call => (await call('GET', '/referrals')).body.balances
const BANK = { bankName: 'GTBank', accountNumber: '0123456789', accountName: 'Ada Obi' }
const withdrawal = (amountMinor, code, extra) => ({ currency: 'USD', amountMinor, code, ...BANK, ...extra })

test('authenticator codes match the published examples', () => {
  const secret = toBase32(Buffer.from('12345678901234567890'))
  assert.equal(secret, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']]) {
    assert.equal(totpCode(secret, Math.floor(seconds / 30)), code)
  }
})

test('with an authenticator on, a password alone does not log in', async () => {
  const ada = await investor()
  const elsewhere = client()
  const login = { email: ada.email, password: PASSWORD }
  assert.equal((await elsewhere('POST', '/login', login)).body.user.twoFactor, false)

  assert.equal((await ada('POST', '/authenticator/setup', { password: 'wrong-password' })).status, 400)
  const { body: { secret, uri } } = await ada('POST', '/authenticator/setup', { password: PASSWORD })
  assert.ok(uri.includes(secret))
  assert.equal((await ada('POST', '/authenticator/enable', { code: '000000' })).status, 400)
  assert.equal((await client()('POST', '/login', login)).body.user.twoFactor, false) // not on until confirmed
  const { recoveryCodes } = (await ada('POST', '/authenticator/enable', { code: codeFor(secret) })).body
  assert.equal(recoveryCodes.length, 8)
  assert.equal((await ada('GET', '/me')).body.user.twoFactor, true)
  assert.equal((await elsewhere('GET', '/dashboard')).status, 401)
  assert.equal((await ada('POST', '/authenticator/setup', { password: PASSWORD })).status, 409)

  const phone = client()
  const asked = await phone('POST', '/login', login)
  assert.deepEqual(asked.body, { codeRequired: true })
  assert.equal((await phone('GET', '/dashboard')).status, 401)
  assert.equal((await phone('POST', '/login', { ...login, code: codeFor(secret) })).status, 400) // spent when turning it on
  nextCode()
  const code = codeFor(secret)
  assert.equal((await phone('POST', '/login', { ...login, password: 'wrong-password', code })).status, 401)
  const both = await Promise.all([client()('POST', '/login', { ...login, code }), client()('POST', '/login', { ...login, code })])
  assert.deepEqual(both.map(r => r.status).sort(), [200, 400])
  assert.equal((await client()('POST', '/login', { ...login, code: recoveryCodes[0].toLowerCase() })).status, 200)
  assert.equal((await client()('POST', '/login', { ...login, code: recoveryCodes[0] })).status, 400)

  nextCode()
  assert.equal((await ada('POST', '/authenticator/disable', { password: PASSWORD, code: '000000' })).status, 400)
  assert.equal((await ada('POST', '/authenticator/disable', { password: 'wrong-password', code: codeFor(secret) })).status, 400)
  assert.equal((await ada('POST', '/authenticator/disable', { password: PASSWORD, code: codeFor(secret) })).status, 200)
  assert.equal((await client()('POST', '/login', login)).body.user.twoFactor, false)
})

test('codes cannot be guessed by trying many', async () => {
  const ada = await investor()
  const { secret } = await protect(ada)
  const login = { email: ada.email, password: PASSWORD }
  for (let i = 0; i < 10; i++) assert.equal((await client()('POST', '/login', { ...login, code: '000000' })).status, 400)
  assert.equal((await client()('POST', '/login', { ...login, code: codeFor(secret) })).status, 429)
})

test('a username is unique, fixed once chosen, and works as a referral code', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  const signUp = (email, username, referralCode) => client()('POST', '/register', { name: 'Ada Obi', email, password: PASSWORD, username, referralCode })
  assert.equal((await signUp('u1@example.com', 'Ada_Obi')).status, 201)
  assert.match((await signUp('u2@example.com', 'ADA_obi')).body.error, /username is taken/)
  assert.match((await signUp('u1@example.com', 'someone')).body.error, /email already exists/)
  for (const bad of ['ab', '1ada', 'a b c', 'ada-obi', 'x'.repeat(21), 'ada\n']) {
    const { status } = await signUp('u3@example.com', bad)
    if (bad === 'ada\n') assert.equal(status, 201) // surrounding space is dropped
    else assert.equal(status, 400, bad)
  }
  for (const reserved of ['tagmi', 'TagMi_Support', 'admin']) assert.equal((await signUp('u4@example.com', reserved)).status, 409)

  const bola = await hasBought(await investor('Bola'))
  const { code: first } = (await bola('GET', '/referrals')).body
  const rival = await investor('Eve')
  assert.equal((await bola('POST', '/username', { username: 'ada_obi' })).status, 409)
  if (/^[A-Z]/.test(first)) assert.equal((await rival('POST', '/username', { username: first })).status, 409)
  assert.equal((await bola('POST', '/username', { username: 'Bola' })).status, 200)
  assert.equal((await bola('POST', '/username', { username: 'bola2' })).status, 409)
  const { code, link } = (await bola('GET', '/referrals')).body
  assert.equal(code, 'bola')
  assert.match(link, /\?ref=bola$/)
  await investor('Chi', '@BOLA')
  await investor('Dayo', first) // links shared before choosing keep working
  assert.deepEqual((await bola('GET', '/referrals')).body.invited, [2, 0, 0])
})

test('a referral code works only after its owner has bought units', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  const ada = await investor()
  assert.equal((await ada('POST', '/username', { username: 'ada_obi' })).status, 200)
  const { referral_code: first } = await db.one('SELECT referral_code FROM users')
  const signUp = referralCode => client()('POST', '/register', { name: 'Bola', email: `bola${people++}@example.com`, password: PASSWORD, referralCode })
  const locked = async () => {
    const { code, link } = (await ada('GET', '/referrals')).body
    assert.deepEqual([code, link], [null, null])
    for (const code of ['ada_obi', first]) assert.match((await signUp(code)).body.error, /not active yet/)
  }
  await locked()
  const txRef = await buy(ada, 1)
  await locked() // ordered but not paid
  await db.run("INSERT INTO allocations (user_id, units, reason, added_by, created_at) VALUES (1, 500, 'Marketing', 1, 1)")
  await locked() // given, not bought
  await webhook(fake.pay(txRef))
  assert.equal((await ada('GET', '/referrals')).body.code, 'ada_obi')
  assert.equal((await signUp('ada_obi')).status, 201)
  assert.equal((await signUp(first)).status, 201)
})

test('someone who referred people before the rule keeps earning from them', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  const ada = await investor()
  const bola = await investor('Bola')
  await db.run('UPDATE users SET referred_by = 1 WHERE email = $1', [bola.email])
  await webhook(fake.pay(await buy(bola, 20)))
  const { code, balances: earned, invited } = (await ada('GET', '/referrals')).body
  assert.deepEqual([code, earned, invited], [null, { USD: 1_000 }, [1, 0, 0]])
})

test('referral earnings buy units, once, and earn nobody a commission', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  const top = await hasBought(await investor('Top'))
  const ada = await hasBought(await investor('Ada Obi', (await top('GET', '/referrals')).body.code))
  const bola = await investor('Bola', (await ada('GET', '/referrals')).body.code)
  await webhook(fake.pay(await buy(bola, 20))) // $100: $10 for Ada, $7 for Top
  const pay = { payWith: 'earnings' }
  assert.equal((await ada('POST', '/orders', order(3, pay))).status, 409)
  assert.equal((await ada('POST', '/orders', order(2, { ...pay, expectedAmountMinor: 1 }))).status, 409)
  assert.equal((await ada('POST', '/orders', order(1, { ...pay, currency: 'NGN', expectedAmountMinor: 750_000 }))).status, 409) // earned in dollars

  const results = await Promise.all([ada('POST', '/orders', order(2, pay)), ada('POST', '/orders', order(2, pay))])
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
  const dashboard = (await ada('GET', '/dashboard')).body
  assert.equal(dashboard.units, 3)
  assert.equal(dashboard.certificates.length, 1)
  assert.equal(dashboard.orders[0].paidWithEarnings, true)
  const { txRef } = results.find(r => r.status === 201).body
  assert.equal((await ada('POST', `/orders/${txRef}/check`)).body.order.status, 'paid')
  assert.equal((await ada('POST', `/orders/${txRef}/cancel`)).status, 409)
  assert.deepEqual(await balances(ada), { USD: 0 })
  assert.deepEqual(await balances(top), { USD: 700 })
})

test('spending earnings needs a code once an authenticator is on', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  const ada = await earner(1_000)
  const { secret } = await protect(ada)
  const buyOne = code => ada('POST', '/orders', order(1, { payWith: 'earnings', code }))
  assert.equal((await buyOne()).status, 400)
  assert.equal((await buyOne('000000')).status, 400)
  assert.equal((await buyOne(codeFor(secret))).status, 201)
})

test('earnings can be withdrawn once, only with an authenticator', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  const ada = await earner(5_000)
  assert.equal((await ada('POST', '/withdrawals', withdrawal(3_000))).status, 403)
  const { secret } = await protect(ada)
  const request = (...args) => ada('POST', '/withdrawals', withdrawal(...args))
  const bad = [
    [999], [-3_000], [3_000.5], ['3000'], [3_000, { currency: 'EUR' }], [3_000, { currency: 'constructor' }],
    [3_000, { accountNumber: '123' }], [3_000, { bankName: '=cmd|x' }], [3_000, { accountName: '' }],
  ]
  for (const [amount, extra] of bad) assert.equal((await request(amount, codeFor(secret), extra)).status, 400, JSON.stringify([amount, extra]))
  assert.equal((await request(5_001, codeFor(secret))).status, 409)
  assert.equal((await request(3_000)).status, 400)
  assert.equal((await request(3_000, codeFor(secret))).status, 201) // none of those used the code up
  assert.deepEqual(await balances(ada), { USD: 2_000 })
  nextCode()
  assert.equal((await request(1_000, codeFor(secret))).status, 409) // one at a time
  const { withdrawals } = (await ada('GET', '/referrals')).body
  assert.deepEqual(withdrawals.map(w => [w.status, w.amountMinor, w.accountEnding]), [['requested', 3_000, '6789']])
  assert.doesNotMatch(JSON.stringify(withdrawals), /0123456789/)
  assert.equal((await client()('POST', '/withdrawals', withdrawal(1_000))).status, 401)

  assert.equal(await closeWithdrawal(db, 1, 'rejected', 'Account name does not match'), true)
  assert.equal(await closeWithdrawal(db, 1, 'paid'), false)
  assert.deepEqual(await balances(ada), { USD: 5_000 })
  assert.equal((await request(5_000, codeFor(secret))).status, 201)
  assert.equal(await closeWithdrawal(db, 2, 'paid'), true)
  const after = (await ada('GET', '/referrals')).body
  assert.deepEqual([after.balances, after.paidOut], [{ USD: 0 }, { USD: 5_000 }])

  await db.run("UPDATE commissions SET status = 'void'") // the purchase was refunded after the money was sent
  assert.deepEqual(await balances(ada), { USD: -5_000 })
  assert.equal((await ada('POST', '/orders', order(1, { payWith: 'earnings' }))).status, 409)
})

test('only a protected admin can see and close withdrawals', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  const ada = await earner(5_000)
  const { secret } = await protect(ada)
  assert.equal((await ada('POST', '/withdrawals', withdrawal(3_000, codeFor(secret)))).status, 201)

  const boss = await investor('Boss')
  const list = call => call('GET', '/admin/withdrawals')
  const close = (call, id, body) => call('POST', `/admin/withdrawals/${id}`, body)
  assert.equal((await list(client())).status, 401)
  assert.equal((await close(client(), 1, { status: 'paid' })).status, 401)
  for (const call of [ada, boss]) {
    assert.equal((await list(call)).status, 404)
    assert.equal((await close(call, 1, { status: 'paid' })).status, 404)
  }
  await investor('Sly').then(call => call('POST', '/register', { name: 'Sly', email: 'sly@example.com', password: PASSWORD, admin: true, is_admin: true }))
  assert.equal((await db.one('SELECT COUNT(*) AS n FROM users WHERE is_admin')).n, 0)

  await db.run('UPDATE users SET is_admin = TRUE WHERE email = $1', [boss.email])
  assert.equal((await list(boss)).status, 403) // no authenticator yet
  assert.equal((await close(boss, 1, { status: 'paid' })).status, 403)
  await protect(boss)
  const [open] = (await list(boss)).body.withdrawals
  assert.deepEqual([open.status, open.accountNumber, open.amountMinor, open.balanceMinor], ['requested', '0123456789', 3_000, 2_000])

  for (const [id, body] of [[1, {}], [1, { status: 'requested' }], [1, { status: 'rejected' }], [1, { status: 'rejected', note: 'x'.repeat(201) }]]) {
    assert.equal((await close(boss, id, body)).status, 400)
  }
  assert.equal((await close(boss, 99, { status: 'paid' })).status, 409)
  assert.equal((await close(boss, 'abc', { status: 'paid' })).status, 409)
  assert.equal((await close(boss, 1, { status: 'paid' })).status, 200)
  assert.equal((await close(boss, 1, { status: 'rejected', note: 'Changed my mind' })).status, 409)
  const [closed] = (await list(boss)).body.withdrawals
  assert.deepEqual([closed.status, closed.handledBy], ['paid', 'Boss'])
  assert.deepEqual(await balances(ada), { USD: 2_000 })
})

test('an admin can give equity and take it back, without touching units that were bought', async () => {
  const ada = await investor()
  await webhook(fake.pay(await buy(ada, 5)))
  const boss = await investor('Boss')
  const give = (call, extra, path = '') => call('POST', `/admin/allocations${path}`, { email: ada.email, units: 500, reason: 'Marketing', ...extra })
  assert.equal((await give(client())).status, 401)
  for (const call of [ada, boss]) {
    assert.equal((await give(call)).status, 404)
    assert.equal((await call('GET', '/admin/allocations')).status, 404)
    assert.equal((await call('POST', '/admin/allocations/1/remove', { reason: 'Left' })).status, 404)
  }
  await db.run('UPDATE users SET is_admin = TRUE WHERE email = $1', [boss.email])
  assert.equal((await give(boss)).status, 403) // no authenticator yet
  await protect(boss)

  for (const extra of [{ units: 0 }, { units: -5 }, { units: 1.5 }, { units: '500' }, { reason: '' }, { email: 'nonsense' }]) {
    assert.equal((await give(boss, extra)).status, 400, JSON.stringify(extra))
  }
  assert.equal((await give(boss, { email: 'nobody@example.com' })).status, 404)
  const onSale = (await ada('GET', '/offering')).body.unitsAvailable
  assert.deepEqual((await give(boss, { email: ada.email.toUpperCase() }, '/preview')).body, { name: 'Ada Obi', email: ada.email })
  assert.equal((await ada('GET', '/dashboard')).body.units, 5) // a preview changes nothing
  assert.equal((await give(boss)).status, 201)
  assert.equal((await ada('GET', '/offering')).body.unitsAvailable, onSale)
  const both = await Promise.all([give(boss, { units: 500_000 }), give(boss, { units: 500_000 })])
  assert.deepEqual(both.map(r => r.status).sort(), [201, 409]) // 850,000 is all there is to give

  const held = (await ada('GET', '/dashboard')).body
  assert.equal(held.units, 500_505)
  assert.equal(held.investedUsdCents, 2_500)
  assert.equal(held.certificates.length, 1)
  assert.equal((await boss('POST', '/admin/allocations/2/remove', { reason: '' })).status, 400)
  assert.equal((await boss('POST', '/admin/allocations/2/remove', { reason: 'Left the team' })).status, 200)
  assert.equal((await boss('POST', '/admin/allocations/2/remove', { reason: 'Left the team' })).status, 409)
  assert.equal((await boss('POST', '/admin/allocations/99/remove', { reason: 'Left the team' })).status, 409)
  assert.equal((await ada('GET', '/dashboard')).body.units, 505)
  const { allocations, unitsAvailable } = (await boss('GET', '/admin/allocations')).body
  assert.equal(unitsAvailable, 849_500)
  assert.deepEqual(allocations.map(a => [a.units, a.addedBy, a.removedBy, a.removeReason]), [[500_000, 'Boss', 'Boss', 'Left the team'], [500, 'Boss', null, null]])
})

test('a withdrawal and a purchase made together cannot spend the same money', async () => {
  await start({ REFERRALS_ENABLED: 'true' })
  mock.timers.setTime(Date.parse('2026-12-01T00:00:00Z'))
  const ada = await earner(1_000)
  const { secret, recoveryCodes: [recovery] } = await protect(ada)
  const results = await Promise.all([
    ada('POST', '/withdrawals', withdrawal(1_000, codeFor(secret))),
    ada('POST', '/orders', order(2, { payWith: 'earnings', code: recovery })),
  ])
  assert.equal(results.filter(r => r.status === 201).length, 1)
  assert.deepEqual(await balances(ada), { USD: 0 })
})

test('the price changes while the server runs, and an order already opened keeps its price', async () => {
  const ada = await investor()
  const before = await buy(ada, 10)
  mock.timers.setTime(Date.parse('2026-12-31T23:00:00Z'))
  assert.equal((await ada('GET', '/offering')).body.priceUsdCents, 1_000)
  assert.equal((await ada('POST', '/orders', order(10))).status, 409)
  await webhook(fake.pay(before))
  await webhook(fake.pay(await buy(ada, 10, { expectedAmountMinor: 10_000 })))
  assert.equal((await ada('GET', '/dashboard')).body.investedUsdCents, 15_000)
})

test('the scheduled payment check needs the cron secret', async () => {
  await start({ CRON_SECRET: 'cron-secret' })
  const ada = await investor()
  const txRef = await buy(ada, 3)
  fake.pay(txRef)
  await db.run('UPDATE orders SET created_at = created_at - 600000')
  const anyone = client()
  assert.equal((await anyone('GET', '/cron/reconcile')).status, 401)
  assert.equal((await anyone('GET', '/cron/reconcile', undefined, { authorization: 'Bearer wrong' })).status, 401)
  assert.equal((await anyone('GET', '/cron/reconcile', undefined, { authorization: 'Bearer cron-secret' })).status, 200)
  assert.equal((await ada('GET', '/dashboard')).body.units, 3)
})

test('production refuses to start half-configured', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /FLW_SECRET_KEY[\s\S]*FIRST_CERTIFICATE_NUMBER/)
})

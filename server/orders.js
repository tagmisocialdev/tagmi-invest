import { randomUUID } from 'node:crypto'
import { INVESTOR_UNITS, MAX_UNITS_PER_ORDER, costMinor, parseUnits, priceAt } from '../shared/offering.js'
import { cleanAddress } from './agreements.js'
import { cleanName } from './auth.js'
import { lockStock } from './db.js'
import { HttpError } from './errors.js'

const HOLD_MS = 30 * 60 * 1000
const EXPIRE_MS = 72 * 60 * 60 * 1000

export function createOrders({ db, config, flutterwave, mailer, referrals, agreements, twoFactor, allocations }) {
  const getOrder = (q, txRef) => q.one('SELECT * FROM orders WHERE tx_ref = $1', [txRef])

  async function unitsSold(q) {
    return config.unitsSoldOffline + (await q.one('SELECT COALESCE(SUM(units), 0) AS n FROM certificates')).n
  }

  /** Units free to sell, ignoring any hold that belongs to exceptRef. */
  async function unitsAvailable(q, exceptRef = '') {
    const { n: held } = await q.one(
      "SELECT COALESCE(SUM(units), 0) AS n FROM orders WHERE status = 'pending' AND held_until > $1 AND tx_ref <> $2",
      [Date.now(), exceptRef],
    )
    return Math.max(0, INVESTOR_UNITS - (await unitsSold(q)) - held)
  }

  async function requireAvailable(tx, units, exceptRef) {
    const available = await unitsAvailable(tx, exceptRef)
    if (units > available) {
      throw new HttpError(409, available
        ? `Only ${available.toLocaleString('en-US')} units are available right now.`
        : 'No units are available right now.')
    }
  }

  // One live hold per investor, so nobody can lock up the round by opening many checkouts.
  const releaseHolds = (tx, userId) => tx.run("UPDATE orders SET held_until = 0 WHERE user_id = $1 AND status = 'pending'", [userId])

  async function create(user, body) {
    if (!flutterwave.configured) throw new HttpError(503, 'Payments are not open yet. Please check back soon.')
    const units = typeof body.units === 'number' ? parseUnits(body.units) : null
    if (!units || units > MAX_UNITS_PER_ORDER) {
      throw new HttpError(400, `Choose between 1 and ${MAX_UNITS_PER_ORDER.toLocaleString('en-US')} units.`)
    }
    if (!Object.hasOwn(config.rates, String(body.currency))) throw new HttpError(400, 'Choose a supported currency.')
    if (body.accepted !== true) throw new HttpError(400, 'Please confirm the investment statement first.')
    const holderName = cleanName(body.holderName)
    const agreement = await agreements.current()
    if (agreement && body.agreementVersion !== agreement.version) {
      throw new HttpError(409, 'Please read and accept the current Shareholders’ Agreement first.')
    }
    const address = agreement ? cleanAddress(body.address) : null
    const { currency } = body
    const priceCents = priceAt()
    const amountMinor = costMinor(units, currency, config.rates, priceCents)
    if (body.expectedAmountMinor !== amountMinor) {
      throw new HttpError(409, 'The price has changed. Refresh the page to see the current total.')
    }

    const txRef = `tagmi-${randomUUID()}`
    const now = Date.now()
    if (body.payWith === 'earnings') {
      if (!config.referralsEnabled) throw new HttpError(404, 'The referral programme is not open.')
      const spend = q => referrals.requireBalance(q, user.id, currency, amountMinor)
      // Checked before the code too, so an order that can't succeed doesn't use the code up.
      await spend(db)
      if (user.twoFactor) await twoFactor.verify(user.id, body.code)
      const number = await db.transaction(async tx => {
        await lockStock(tx)
        await requireAvailable(tx, units)
        await spend(tx)
        const order = await tx.one(
          `INSERT INTO orders (tx_ref, user_id, holder_name, units, price_usd_cents, currency, amount_minor, status, held_until, created_at,
             address, agreement_version, settled_at, paid_with_earnings)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'paid', 0, $8, $9, $10, $8, TRUE) RETURNING *`,
          [txRef, user.id, holderName, units, priceCents, currency, amountMinor, now, address, agreement?.version ?? null],
        )
        return allot(tx, order, now)
      })
      await sendCertificate(number)
      return { txRef }
    }
    await db.transaction(async tx => {
      await lockStock(tx)
      await releaseHolds(tx, user.id)
      await requireAvailable(tx, units)
      await tx.run(
        `INSERT INTO orders (tx_ref, user_id, holder_name, units, price_usd_cents, currency, amount_minor, status, held_until, created_at,
           address, agreement_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9, $10, $11)`,
        [txRef, user.id, holderName, units, priceCents, currency, amountMinor, now + HOLD_MS, now, address, agreement?.version ?? null],
      )
    })

    try {
      const link = await flutterwave.createCheckout({
        txRef,
        amount: amountMinor / 100,
        currency,
        redirectUrl: `${config.appUrl}/payment/callback`,
        customer: { email: user.email, name: user.name },
        description: `${units.toLocaleString('en-US')} TagMi ${units === 1 ? 'unit' : 'units'}`,
      })
      await db.run('UPDATE orders SET payment_link = $1 WHERE tx_ref = $2', [link, txRef])
      return { txRef, link }
    } catch (error) {
      console.error(`[orders] could not open checkout for ${txRef}:`, error.message)
      await db.run("UPDATE orders SET status = 'failed', held_until = 0 WHERE tx_ref = $1", [txRef])
      throw new HttpError(502, 'We could not reach the payment provider. You have not been charged; please try again.')
    }
  }

  async function ownOrder(user, txRef) {
    const order = await getOrder(db, txRef)
    if (!order || order.user_id !== user.id) throw new HttpError(404, 'Order not found.')
    return order
  }

  /** Re-checks stock before sending someone back to an unpaid checkout. */
  async function resume(user, txRef) {
    await ownOrder(user, txRef)
    return db.transaction(async tx => {
      await lockStock(tx)
      const order = await getOrder(tx, txRef)
      if (order.status !== 'pending' || !order.payment_link) throw new HttpError(409, 'This order can no longer be paid.')
      await releaseHolds(tx, user.id)
      await requireAvailable(tx, order.units, txRef)
      await tx.run('UPDATE orders SET held_until = $1 WHERE tx_ref = $2', [Date.now() + HOLD_MS, txRef])
      return { link: order.payment_link }
    })
  }

  /**
   * Cancels an unpaid order. The buyer's word that they haven't paid is never trusted: Flutterwave is
   * asked before and after its checkout page is closed, so a payment made meanwhile still counts.
   * If Flutterwave can't be reached, nothing is cancelled.
   */
  async function cancel(user, txRef) {
    const order = await ownOrder(user, txRef)
    if (order.status === 'cancelled') return publicOrder(order)
    if (order.status === 'paid' || order.status === 'review') throw new HttpError(409, 'This order has been paid, so it cannot be cancelled.')
    if (order.status !== 'pending') throw new HttpError(409, 'This order is already closed.')
    // Without a link the checkout is still being opened, so there is nothing to close yet.
    if (!order.payment_link) throw new HttpError(409, 'This order is still being set up. Please try again in a minute.')

    const paid = async () => {
      const payment = await flutterwave.verifyByReference(txRef)
      if (payment?.status === 'pending') {
        throw new HttpError(409, 'A payment for this order is still being processed, so it cannot be cancelled now.')
      }
      await settle(txRef, payment)
      return payment?.status === 'successful'
    }
    try {
      if (!(await paid())) {
        await flutterwave.disableCheckout(order.payment_link)
        if (!(await paid())) {
          await db.transaction(async tx => {
            await lockStock(tx)
            await tx.run("UPDATE orders SET status = 'cancelled', held_until = 0 WHERE tx_ref = $1 AND status = 'pending'", [txRef])
          })
        }
      }
    } catch (error) {
      if (error instanceof HttpError) throw error
      console.error(`[orders] could not cancel ${txRef}:`, error.message)
      throw new HttpError(502, 'We could not cancel this order right now. Please try again in a moment.')
    }
    return publicOrder(await getOrder(db, txRef))
  }

  /** Issues the certificate for an order just marked paid. Only call it while holding the stock lock. */
  async function allot(tx, order, now) {
    const { n: last } = await tx.one('SELECT COALESCE(MAX(number), 0) AS n FROM certificates')
    const number = Math.max(last + 1, config.firstCertificateNumber)
    await tx.run('INSERT INTO certificates VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [number, order.tx_ref, order.user_id, order.holder_name, order.units, config.testPayments, now])
    await referrals.record(tx, order, now)
    return number
  }

  async function sendCertificate(number) {
    const certificate = await db.one('SELECT * FROM certificates WHERE number = $1', [number])
    const user = await db.one('SELECT * FROM users WHERE id = $1', [certificate.user_id])
    mailer.sendCertificate(user, certificate)
  }

  /**
   * Turns a Flutterwave payment into shares. `payment` must come from Flutterwave's verify API, never
   * from a browser or a webhook body. Safe to call repeatedly or at the same time from several
   * servers: the stock lock makes an order settle at most once.
   */
  async function settle(txRef, payment) {
    if (!payment || payment.status !== 'successful') return
    if (payment.tx_ref !== txRef) throw new HttpError(400, 'That payment belongs to a different order.')

    const issued = await db.transaction(async tx => {
      await lockStock(tx)
      const order = await getOrder(tx, txRef)
      if (!order) return null
      if (order.status === 'paid' || order.status === 'review') {
        if (order.flw_transaction_id !== String(payment.id)) {
          console.error(`[orders] second payment ${payment.id} received for settled order ${txRef}; refund it`)
        }
        return null
      }

      const receivedMinor = Math.round(Number(payment.amount) * 100)
      let reason = null
      // Never allotted automatically, or cancelling would be a way to keep an old price open.
      if (order.status === 'cancelled') reason = 'paid after the buyer cancelled'
      else if (payment.currency !== order.currency) reason = `paid in ${payment.currency}, expected ${order.currency}`
      else if (!(receivedMinor >= order.amount_minor)) reason = `underpaid: ${receivedMinor} of ${order.amount_minor}`
      else if (order.units > INVESTOR_UNITS - (await unitsSold(tx))) reason = 'units sold out before payment arrived'

      const now = Date.now()
      await tx.run(
        `UPDATE orders SET status = $1, review_reason = $2, flw_transaction_id = $3, held_until = 0, settled_at = $4
         WHERE tx_ref = $5`,
        [reason ? 'review' : 'paid', reason, String(payment.id), now, txRef],
      )
      if (reason) {
        console.error(`[orders] ${txRef} needs review: ${reason}`)
        return null
      }
      return allot(tx, order, now)
    })
    if (issued !== null) await sendCertificate(issued)
  }

  async function check(user, txRef, transactionId) {
    const order = await ownOrder(user, txRef)
    if (order.status !== 'paid' && order.status !== 'review') {
      let payment
      try {
        payment = /^\d+$/.test(String(transactionId ?? ''))
          ? await flutterwave.verifyById(transactionId)
          : await flutterwave.verifyByReference(txRef)
      } catch (error) {
        console.error('[orders]', error.message)
        throw new HttpError(502, 'We could not confirm the payment yet. If you paid, it will appear here shortly.')
      }
      await settle(txRef, payment)
    }
    return publicOrder(await getOrder(db, txRef))
  }

  async function handleWebhook(event) {
    // Older Flutterwave accounts send the payment itself, with txRef, instead of wrapping it in data.
    const txRef = event?.data?.tx_ref ?? event?.txRef
    if (typeof txRef !== 'string' || !(await getOrder(db, txRef))) return
    await settle(txRef, event.data?.id
      ? await flutterwave.verifyById(event.data.id)
      : await flutterwave.verifyByReference(txRef))
  }

  /** Catches payments whose webhook never arrived and whose buyer closed the tab. */
  async function reconcile() {
    if (!flutterwave.configured) return
    const now = Date.now()
    const pending = await db.query(
      `SELECT tx_ref, created_at, status, payment_link FROM orders
       WHERE created_at < $1 AND (status = 'pending' OR (status = 'cancelled' AND created_at > $2)) ORDER BY created_at`,
      [now - 2 * 60 * 1000, now - EXPIRE_MS],
    )
    for (const { tx_ref: txRef, created_at: createdAt, status, payment_link: link } of pending) {
      try {
        await settle(txRef, await flutterwave.verifyByReference(txRef))
        if (status === 'pending' && createdAt < now - EXPIRE_MS) {
          // Otherwise the page could still be paid at the old price long after the order expired.
          if (link) await flutterwave.disableCheckout(link).catch(error => console.error('[orders]', error.message))
          await db.run("UPDATE orders SET status = 'expired', held_until = 0 WHERE tx_ref = $1 AND status = 'pending'", [txRef])
        }
      } catch (error) {
        console.error(`[orders] could not reconcile ${txRef}:`, error.message)
      }
    }
  }

  async function publicOrder(order) {
    const certificate = await db.one('SELECT number FROM certificates WHERE tx_ref = $1', [order.tx_ref])
    return {
      txRef: order.tx_ref,
      units: order.units,
      holderName: order.holder_name,
      currency: order.currency,
      amountMinor: order.amount_minor,
      status: order.status,
      paidWithEarnings: order.paid_with_earnings,
      createdAt: order.created_at,
      certificateNumber: certificate?.number ?? null,
      hasAgreement: order.agreement_version !== null,
    }
  }

  async function dashboard(user) {
    const orders = await db.query('SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC', [user.id])
    const certificates = await db.query(
      `SELECT c.*, o.agreement_version FROM certificates c JOIN orders o ON o.tx_ref = c.tx_ref
       WHERE c.user_id = $1 ORDER BY c.number DESC`,
      [user.id],
    )
    const paid = orders.filter(order => order.status === 'paid')
    const allocated = await allocations.forUser(user)
    return {
      units: [...paid, ...allocated].reduce((sum, { units }) => sum + units, 0),
      allocations: allocated,
      investedUsdCents: paid.reduce((sum, order) => sum + order.units * order.price_usd_cents, 0),
      orders: await Promise.all(orders.map(publicOrder)),
      certificates: certificates.map(c => ({
        number: c.number, holderName: c.holder_name, units: c.units, issuedAt: c.issued_at, isTest: c.is_test,
        hasAgreement: c.agreement_version !== null,
      })),
      supportEmail: config.supportEmail,
    }
  }

  return {
    create, resume, cancel, check, settle, handleWebhook, reconcile, dashboard,
    async offering() {
      return {
        priceUsdCents: priceAt(),
        rates: config.rates,
        unitsSold: Math.min(INVESTOR_UNITS, await unitsSold(db)),
        unitsAvailable: await unitsAvailable(db),
        paymentsOpen: flutterwave.configured,
        testPayments: config.testPayments,
        agreement: await agreements.current(),
      }
    },
    async certificateFor(user, number) {
      const certificate = await db.one('SELECT * FROM certificates WHERE number = $1 AND user_id = $2', [number, user.id])
      if (!certificate) throw new HttpError(404, 'Certificate not found.')
      return certificate
    },
    /** What an investor accepted, with the certificate it led to. */
    async agreementFor(user, number) {
      const certificate = await this.certificateFor(user, number)
      const order = await getOrder(db, certificate.tx_ref)
      if (!order.agreement_version) throw new HttpError(404, 'There is no agreement for this certificate.')
      return { certificate, order, agreement: await agreements.find(order.agreement_version) }
    },
  }
}

// A stand-in for Flutterwave's v3 API, for automated tests and `npm run dev:demo`. No real money.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

export function createFakeFlutterwave({ webhookUrl, webhookHash } = {}) {
  const checkouts = new Map()
  const transactions = new Map()
  const disabled = new Set()
  // Tests set this to act at the moment a checkout is being closed.
  const hooks = { onDisable: null }
  // Must not repeat after a restart: the demo database remembers earlier transactions.
  let nextId = Date.now()

  function pay(txRef, overrides = {}) {
    const checkout = checkouts.get(txRef)
    const transaction = {
      id: nextId++, tx_ref: txRef, amount: checkout.amount, currency: checkout.currency, status: 'successful', ...overrides,
    }
    transactions.set(transaction.id, transaction)
    return transaction
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`)
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const found = transaction => transaction
      ? json(200, { status: 'success', message: 'Transaction fetched successfully', data: transaction })
      : json(400, { status: 'error', message: 'No transaction was found for this id', data: null })

    if (req.method === 'POST' && url.pathname === '/payments') {
      let raw = ''
      for await (const chunk of req) raw += chunk
      const body = JSON.parse(raw)
      checkouts.set(body.tx_ref, body)
      return json(200, { status: 'success', message: 'Hosted Link', data: { link: `${url.origin}/pay/${body.tx_ref}` } })
    }
    if (req.method === 'POST' && url.pathname === '/payments/link/disable') {
      let raw = ''
      for await (const chunk of req) raw += chunk
      const txRef = JSON.parse(raw).link.split('/pay/')[1]
      if (hooks.onDisable?.(txRef) === false) return json(500, { status: 'error', message: 'Service unavailable', data: null })
      if (!checkouts.has(txRef)) return json(400, { status: 'error', message: 'Invalid Link', data: null })
      if (disabled.has(txRef)) return json(400, { status: 'error', message: 'This payment link is currently inactive', data: null })
      disabled.add(txRef)
      return json(200, { status: 'success', message: 'LINK DISABLED', data: true })
    }
    if (url.pathname === '/transactions/verify_by_reference') {
      return found([...transactions.values()].find(t => t.tx_ref === url.searchParams.get('tx_ref')))
    }
    const verify = /^\/transactions\/(\d+)\/verify$/.exec(url.pathname)
    if (verify) return found(transactions.get(Number(verify[1])))

    const page = /^\/pay\/([\w-]+)(\/confirm|\/cancel)?$/.exec(url.pathname)
    const checkout = page && checkouts.get(page[1])
    if (!checkout) return json(404, { status: 'error', message: 'Unknown path' })
    if (disabled.has(page[1])) return json(400, { status: 'error', message: 'This payment link is currently inactive' })
    if (!page[2]) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(`<!doctype html><title>Fake checkout</title><body style="font:16px sans-serif;max-width:420px;margin:80px auto">
        <h1>Fake checkout</h1><p>Local testing only. No money moves.</p><p><b>${checkout.currency} ${checkout.amount}</b></p>
        <p><a id="pay" href="/pay/${page[1]}/confirm">Pay</a> &nbsp; <a id="cancel" href="/pay/${page[1]}/cancel">Cancel</a></p>`)
    }
    const back = new URL(checkout.redirect_url)
    back.searchParams.set('tx_ref', page[1])
    back.searchParams.set('status', page[2] === '/cancel' ? 'cancelled' : 'successful')
    if (page[2] === '/confirm') {
      const transaction = pay(page[1])
      back.searchParams.set('transaction_id', transaction.id)
      if (webhookUrl) {
        fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'verif-hash': webhookHash },
          body: JSON.stringify({ event: 'charge.completed', data: transaction }),
        }).catch(error => console.error('webhook not delivered:', error.message))
      }
    }
    res.writeHead(302, { Location: back.href })
    res.end()
  })
  return { server, pay, disabled, hooks }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  createFakeFlutterwave({ webhookUrl: 'http://localhost:8787/api/webhooks/flutterwave', webhookHash: 'demo-hash' })
    .server.listen(8788, () => console.log('Fake Flutterwave on http://localhost:8788'))
}

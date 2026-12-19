// Runs the site and API as one long-lived process, for development or a normal server. Vercel uses api/index.js.
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { migrate, openDatabase } from './db.js'

const config = loadConfig()
const db = await openDatabase(config.database)
await migrate(db)
const { app, orders } = createApp({ config, db })

const server = app.listen(config.port, error => {
  if (error) throw error
  console.log(`TagMi server listening on port ${config.port}`)
  if (!config.flutterwave.secretKey) console.warn('FLW_SECRET_KEY is not set: payments are closed.')
  else if (config.testPayments) console.warn('Using test payments: certificates will be marked TEST.')
  if (!config.smtpUrl) console.warn('SMTP_URL is not set: emails will not be sent.')
})

let reconciling = false
async function reconcile() {
  if (reconciling) return
  reconciling = true
  try {
    await orders.reconcile()
  } finally {
    reconciling = false
  }
}
// Once at startup too, to pick up anything paid while the server was down.
reconcile()
const timer = setInterval(reconcile, 5 * 60 * 1000)

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    clearInterval(timer)
    server.close(async () => {
      await db.close()
      process.exit(0)
    })
    server.closeIdleConnections()
  })
}

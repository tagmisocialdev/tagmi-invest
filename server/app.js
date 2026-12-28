import { createHash, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import { createAgreements } from './agreements.js'
import { createAllocations } from './allocations.js'
import { createAuth } from './auth.js'
import { renderAgreement } from './certificate/agreement.js'
import { renderPdf, renderPng } from './certificate/render.js'
import { HttpError } from './errors.js'
import { createFlutterwave } from './flutterwave.js'
import { createMailer } from './mailer.js'
import { createOrders } from './orders.js'
import { DatabaseStore } from './rate-limit-store.js'
import { createReferrals } from './referrals.js'
import { createTwoFactor } from './two-factor.js'
import { createWithdrawals } from './withdrawals.js'

const sha256 = text => createHash('sha256').update(String(text ?? '')).digest()
const safeEqual = (a, b) => timingSafeEqual(sha256(a), sha256(b))

const DIST = fileURLToPath(new URL('../dist', import.meta.url))

export function createApp({ config, db }) {
  const flutterwave = createFlutterwave(config.flutterwave)
  const mailer = createMailer(config)
  const referrals = createReferrals({ db, config })
  const twoFactor = createTwoFactor({ db, mailer })
  const auth = createAuth({ db, config, mailer, referrals, twoFactor })
  const withdrawals = createWithdrawals({ db, config, mailer, referrals, twoFactor })
  const agreements = createAgreements(db)
  const allocations = createAllocations({ db, mailer })
  const orders = createOrders({ db, config, flutterwave, mailer, referrals, agreements, twoFactor, allocations })

  const app = express()
  app.set('trust proxy', config.trustProxy)
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", 'data:', 'https://images.unsplash.com'],
        frameSrc: ['https://www.youtube.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        upgradeInsecureRequests: config.production ? [] : null,
      },
    },
    // YouTube refuses to play embeds that arrive without a referrer.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }))

  const api = express.Router()
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  api.use(express.json({ limit: '100kb' }))

  // Vercel Cron calls this with the CRON_SECRET it was given, standing in for the timer in server/index.js.
  api.get('/cron/reconcile', async (req, res) => {
    if (!config.cronSecret || !safeEqual(req.get('authorization'), `Bearer ${config.cronSecret}`)) return res.sendStatus(401)
    await orders.reconcile()
    res.json({})
  })

  api.post('/webhooks/flutterwave', async (req, res) => {
    if (!flutterwave.isGenuineWebhook(req.get('verif-hash'))) return res.sendStatus(401)
    await orders.handleWebhook(req.body)
    res.sendStatus(200)
  })

  // SameSite=Lax already blocks most cross-site posts; this covers sibling subdomains.
  const appOrigin = new URL(config.appUrl).origin
  api.use((req, res, next) => {
    const origin = req.get('origin')
    if (req.method !== 'GET' && origin && origin !== appOrigin) throw new HttpError(403, 'Request blocked.')
    req.body ??= {}
    next()
  })

  let limits = 0
  const limit = (max, minutes, options) => rateLimit({
    store: new DatabaseStore(db, `${limits++}:`),
    windowMs: minutes * 60_000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
    ...options,
  })
  // For routes behind requireUser: counts each account, wherever it connects from.
  const perUser = { keyGenerator: req => `user:${req.user.id}` }
  const credentialLimit = limit(20, 15)
  const requireUser = async (req, res, next) => {
    req.user = await auth.currentUser(req)
    if (!req.user) throw new HttpError(401, 'Please log in.')
    next()
  }

  api.get('/offering', async (req, res) => res.json(await orders.offering()))
  api.get('/me', async (req, res) => {
    const user = await auth.currentUser(req)
    res.json({ user: user && { email: user.email, name: user.name, twoFactor: user.twoFactor, admin: user.admin }, referralsOpen: config.referralsEnabled })
  })
  api.post('/register', credentialLimit, async (req, res) => res.status(201).json(await auth.register(res, req.body)))
  api.post('/login', credentialLimit, async (req, res) => res.json(await auth.login(res, req.body)))
  api.post('/logout', async (req, res) => {
    await auth.logout(req, res)
    res.json({})
  })
  api.post('/forgot-password', limit(5, 15), async (req, res) => {
    await auth.requestReset(req.body)
    res.json({})
  })
  api.post('/reset-password', credentialLimit, async (req, res) => {
    await auth.resetPassword(req.body)
    res.json({})
  })

  api.get('/dashboard', requireUser, async (req, res) => res.json(await orders.dashboard(req.user)))
  api.get('/referrals', requireUser, async (req, res) => res.json(await referrals.summary(req.user)))
  // Anyone who isn't an admin is told the page doesn't exist.
  const requireAdmin = (req, res, next) => {
    if (!req.user.admin) throw new HttpError(404, 'Not found.')
    if (!req.user.twoFactor) throw new HttpError(403, 'Turn on Google Authenticator to use the admin page.')
    next()
  }
  api.get('/admin/withdrawals', requireUser, requireAdmin, async (req, res) => res.json({ withdrawals: await withdrawals.list() }))
  api.post('/admin/withdrawals/:id', requireUser, requireAdmin, async (req, res) => {
    await withdrawals.close(req.user, req.params.id, req.body)
    res.json({})
  })

  api.get('/admin/allocations', requireUser, requireAdmin, async (req, res) => res.json(await allocations.list()))
  api.post('/admin/allocations/preview', requireUser, requireAdmin, async (req, res) => res.json(await allocations.preview(req.body)))
  api.post('/admin/allocations', requireUser, requireAdmin, async (req, res) => {
    await allocations.add(req.user, req.body)
    res.status(201).json({})
  })
  api.post('/admin/allocations/:id/remove', requireUser, requireAdmin, async (req, res) => {
    await allocations.remove(req.user, req.params.id, req.body)
    res.json({})
  })

  api.post('/username', requireUser, limit(20, 15, perUser), async (req, res) => {
    await referrals.chooseUsername(req.user, req.body)
    res.json({})
  })
  api.post('/withdrawals', requireUser, limit(20, 15, perUser), async (req, res) => {
    await withdrawals.request(req.user, req.body)
    res.status(201).json({})
  })

  const securityLimit = limit(20, 15, perUser)
  api.post('/authenticator/setup', requireUser, securityLimit, async (req, res) => res.json(await twoFactor.setup(req.user, req.body)))
  api.post('/authenticator/enable', requireUser, securityLimit, async (req, res) => {
    const codes = await twoFactor.enable(req.user, req.body)
    // Anyone already logged in elsewhere got in without a code.
    await auth.endOtherSessions(req)
    res.json(codes)
  })
  api.post('/authenticator/disable', requireUser, securityLimit, async (req, res) => {
    await twoFactor.disable(req.user, req.body)
    res.json({})
  })

  api.post('/orders', limit(20, 15), requireUser, async (req, res) => {
    res.status(201).json(await orders.create(req.user, req.body))
  })
  api.post('/orders/:txRef/resume', requireUser, limit(30, 15, perUser), async (req, res) => res.json(await orders.resume(req.user, req.params.txRef)))
  api.post('/orders/:txRef/cancel', requireUser, limit(20, 15, perUser), async (req, res) => {
    res.json({ order: await orders.cancel(req.user, req.params.txRef) })
  })
  api.post('/orders/:txRef/check', limit(60, 15), requireUser, async (req, res) => {
    res.json({ order: await orders.check(req.user, req.params.txRef, req.body.transactionId) })
  })

  api.get('/certificates/:file', limit(120, 15), requireUser, async (req, res) => {
    const match = /^(\d{1,9})\.(pdf|png)$/.exec(req.params.file)
    if (!match) throw new HttpError(404, 'Certificate not found.')
    const certificate = await orders.certificateFor(req.user, Number(match[1]))
    // A certificate never changes once issued, and drawing one takes seconds, so the browser keeps its copy.
    res.set('Cache-Control', 'private, max-age=31536000, immutable')
    if (match[2] === 'pdf') {
      res.attachment(`tagmi-certificate-${certificate.number}.pdf`)
      res.type('pdf').send(await renderPdf(certificate))
    } else {
      res.type('png').send(renderPng(certificate, 1440))
    }
  })

  // Everyone buying reads the same current version. A shareholder's own copy adds their details to the one they accepted.
  api.get('/agreements/current.pdf', limit(60, 15), requireUser, async (req, res) => {
    const current = await agreements.current()
    if (!current) throw new HttpError(404, 'There is no agreement to show.')
    res.set('Content-Disposition', 'inline; filename="tagmi-shareholders-agreement.pdf"')
    res.type('pdf').send(Buffer.from((await agreements.find(current.version)).pdf))
  })
  api.get('/agreements/:file', limit(60, 15), requireUser, async (req, res) => {
    const match = /^(\d{1,9})\.pdf$/.exec(req.params.file)
    if (!match) throw new HttpError(404, 'Agreement not found.')
    const details = await orders.agreementFor(req.user, Number(match[1]))
    res.attachment(`tagmi-shareholders-agreement-${match[1]}.pdf`)
    res.type('pdf').send(await renderAgreement(details))
  })

  api.use(() => { throw new HttpError(404, 'Not found.') })
  app.use('/api', api)

  if (existsSync(DIST)) {
    app.use(express.static(DIST))
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: DIST }))
  }

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    const known = error instanceof HttpError || (error.expose && error.status < 500)
    if (!known) console.error(error)
    res.status(known ? error.status : 500).json({ error: known ? error.message : 'Something went wrong. Please try again.' })
  })

  return { app, orders }
}

import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { randomCode } from './db.js'
import { HttpError } from './errors.js'
import { cleanUsername } from './referrals.js'

const scryptAsync = promisify(scrypt)
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const SESSION_MS = 7 * 24 * 60 * 60 * 1000
const RESET_MS = 60 * 60 * 1000
const COOKIE = 'tagmi_session'

const sha256 = text => createHash('sha256').update(text).digest('hex')

async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt, 32, SCRYPT)
  return `${salt.toString('hex')}:${key.toString('hex')}`
}

export async function passwordMatches(password, stored) {
  const [salt, key] = stored.split(':').map(part => Buffer.from(part, 'hex'))
  return timingSafeEqual(await scryptAsync(password, salt, 32, SCRYPT), key)
}

export function cleanEmail(value) {
  const email = String(value ?? '').trim().toLowerCase()
  if (email.length > 254 || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) {
    throw new HttpError(400, 'Enter a valid email address.')
  }
  return email
}

/** Latin script only, because that is what the certificate typeface can print. */
export function cleanName(value) {
  const name = String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 80) {
    throw new HttpError(400, 'Enter the full legal name, between 2 and 80 characters.')
  }
  if (!/^[\p{Script=Latin}\p{M}\d .,'’&()-]+$/u.test(name) || !/\p{L}/u.test(name)) {
    throw new HttpError(400, 'The name can only use Latin letters, numbers, spaces and simple punctuation.')
  }
  return name
}

function cleanPassword(value) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 200) {
    throw new HttpError(400, 'Use a password of at least 10 characters.')
  }
  return value
}

export function createAuth({ db, config, mailer, referrals, twoFactor }) {
  const decoyHash = hashPassword(randomBytes(16).toString('hex'))
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.appUrl.startsWith('https://'),
    path: '/',
  }

  async function startSession(res, userId) {
    const token = randomBytes(32).toString('base64url')
    await db.run('DELETE FROM sessions WHERE expires_at < $1', [Date.now()])
    await db.run('INSERT INTO sessions VALUES ($1, $2, $3)', [sha256(token), userId, Date.now() + SESSION_MS])
    res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS })
  }

  function readToken(req) {
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const [key, value] = part.trim().split('=')
      if (key === COOKIE) return value
    }
    return null
  }

  return {
    async register(res, body) {
      const name = cleanName(body.name)
      const email = cleanEmail(body.email)
      const referrerId = await referrals.referrerId(body.referralCode)
      // Optional here: anyone without one can choose it later on the referrals page.
      const username = body.username ? await cleanUsername(db, body.username) : null
      const passwordHash = await hashPassword(cleanPassword(body.password))
      const created = await db.one(
        `INSERT INTO users (email, name, password_hash, created_at, referral_code, referred_by, username)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING RETURNING id`,
        [email, name, passwordHash, Date.now(), randomCode(8), referrerId, username],
      )
      if (!created) {
        // Taken by someone else signing up at the same moment.
        if (!(await db.one('SELECT id FROM users WHERE email = $1', [email]))) throw new HttpError(409, 'That username is taken. Try another one.')
        throw new HttpError(409, 'An account with this email already exists. Log in instead.')
      }
      await startSession(res, created.id)
      return { user: { email, name, twoFactor: false, admin: false } }
    },

    async login(res, body) {
      const email = String(body.email ?? '').trim().toLowerCase()
      const password = String(body.password ?? '').slice(0, 200)
      const user = await db.one('SELECT * FROM users WHERE email = $1', [email])
      // Hash either way so response time doesn't reveal which emails have accounts.
      const ok = await passwordMatches(password, user?.password_hash ?? (await decoyHash))
      if (!user || !ok) throw new HttpError(401, 'Incorrect email or password.')
      const enabled = user.totp_enabled_at !== null
      if (enabled) {
        if (!body.code) return { codeRequired: true }
        await twoFactor.verify(user.id, body.code)
      }
      await startSession(res, user.id)
      return { user: { email: user.email, name: user.name, twoFactor: enabled, admin: user.is_admin } }
    },

    async logout(req, res) {
      const token = readToken(req)
      if (token) await db.run('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)])
      res.clearCookie(COOKIE, cookieOptions)
    },

    async endOtherSessions(req) {
      await db.run('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [req.user.id, sha256(readToken(req))])
    },

    async requestReset(body) {
      const email = cleanEmail(body.email)
      if (!mailer.available) {
        throw new HttpError(503, 'Password reset by email is not available yet. Please contact support.')
      }
      const user = await db.one('SELECT * FROM users WHERE email = $1', [email])
      if (!user) return
      const token = randomBytes(32).toString('base64url')
      await db.run('DELETE FROM password_resets WHERE user_id = $1 OR expires_at < $2', [user.id, Date.now()])
      await db.run('INSERT INTO password_resets VALUES ($1, $2, $3)', [sha256(token), user.id, Date.now() + RESET_MS])
      // Not awaited: waiting on SMTP only for real accounts would reveal they exist.
      mailer.sendReset(user, `${config.appUrl}/reset-password#${token}`)
    },

    async resetPassword(body) {
      const passwordHash = await hashPassword(cleanPassword(body.password))
      await db.transaction(async tx => {
        const reset = await tx.one(
          'DELETE FROM password_resets WHERE token_hash = $1 AND expires_at > $2 RETURNING user_id',
          [sha256(String(body.token ?? '')), Date.now()],
        )
        if (!reset) throw new HttpError(400, 'This reset link has expired or was already used. Request a new one.')
        await tx.run('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, reset.user_id])
        await tx.run('DELETE FROM sessions WHERE user_id = $1', [reset.user_id])
      })
    },

    async currentUser(req) {
      const token = readToken(req)
      if (!token) return null
      return (await db.one(
        `SELECT users.id, users.email, users.name, users.totp_enabled_at IS NOT NULL AS "twoFactor", users.is_admin AS admin FROM sessions
         JOIN users ON users.id = sessions.user_id
         WHERE token_hash = $1 AND expires_at > $2`,
        [sha256(token), Date.now()],
      )) ?? null
    },
  }
}

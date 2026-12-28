// Turns Google Authenticator off for an investor who lost both their phone and their recovery codes.
// Confirm who they are first: this removes the protection on their account and their earnings.
import { loadConfig } from './config.js'
import { openDatabase } from './db.js'
import { turnOff } from './two-factor.js'

const email = process.argv[2]?.trim().toLowerCase()
const db = await openDatabase(loadConfig().database)
const user = email && await db.one('SELECT id FROM users WHERE email = $1 AND totp_enabled_at IS NOT NULL', [email])
if (user) {
  await turnOff(db, user.id)
  await db.run('DELETE FROM sessions WHERE user_id = $1', [user.id])
  console.log(`Google Authenticator is off for ${email}, and they are logged out everywhere.`)
} else {
  console.error(email ? 'No account with that email has Google Authenticator on.' : 'Give the email address of the account.')
  process.exitCode = 1
}
await db.close()

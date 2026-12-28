// Lists the admins. With --add EMAIL or --remove EMAIL, changes who can open the admin page.
// Deliberately a command, not a setting on the site: only someone who can reach the database can make an admin.
import { loadConfig } from './config.js'
import { openDatabase } from './db.js'

const db = await openDatabase(loadConfig().database)
const [action, address] = process.argv.slice(2)
const email = address?.trim().toLowerCase()

if (!action) {
  const admins = await db.query('SELECT name, email, totp_enabled_at IS NOT NULL AS protected FROM users WHERE is_admin ORDER BY id')
  for (const admin of admins) console.log(`${admin.name} <${admin.email}>${admin.protected ? '' : ': cannot open the page until Google Authenticator is on'}`)
  if (!admins.length) console.log('There are no admins.')
} else if (['--add', '--remove'].includes(action) && email) {
  const user = await db.one(
    'UPDATE users SET is_admin = $1 WHERE email = $2 RETURNING name, totp_enabled_at IS NOT NULL AS protected',
    [action === '--add', email],
  )
  if (!user) {
    console.error('No account has that email. They need to create one on the site first.')
    process.exitCode = 1
  } else if (action === '--remove') console.log(`${user.name} is no longer an admin.`)
  else console.log(`${user.name} is now an admin.${user.protected ? '' : ' They must turn on Google Authenticator before the page opens.'}`)
} else {
  console.error('Use --add EMAIL or --remove EMAIL.')
  process.exitCode = 1
}
await db.close()

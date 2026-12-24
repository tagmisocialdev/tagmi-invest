// Vercel runs this as a function for every /api request (see vercel.json). The site itself is served from dist/.
import { ConfigError, loadConfig } from '../server/config.js'

let handler
try {
  const config = loadConfig()
  // Imported here so that a package that fails to load is reported below too.
  const { createApp } = await import('../server/app.js')
  const { openDatabase } = await import('../server/db.js')
  handler = createApp({ config, db: await openDatabase(config.database) }).app
} catch (error) {
  // Left to crash, Vercel would only say FUNCTION_INVOCATION_FAILED. The full error goes to its logs.
  console.error(error)
  const body = JSON.stringify({
    error: 'The service is temporarily unavailable. Please try again later.',
    reason: error instanceof ConfigError ? error.problems : 'startup failed',
  })
  handler = (req, res) => {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(body)
  }
}

export default handler

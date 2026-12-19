// Vercel runs this as a function for every /api request (see vercel.json). The site itself is served from dist/.
import { createApp } from '../server/app.js'
import { loadConfig } from '../server/config.js'
import { openDatabase } from '../server/db.js'

const config = loadConfig()
const { app } = createApp({ config, db: await openDatabase(config.database) })

export default app

// Creates any missing tables. Safe to run again: existing tables and data are left alone.
import { loadConfig } from './config.js'
import { migrate, openDatabase } from './db.js'

const db = await openDatabase(loadConfig().database)
await migrate(db)
await db.close()
console.log('Database tables are up to date.')

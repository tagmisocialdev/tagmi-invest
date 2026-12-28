import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'

// 32 characters, leaving out 0, 1, I and O, which are easily confused when read aloud or copied.
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const randomCode = length => Array.from(randomBytes(length), byte => CODE_ALPHABET[byte % 32]).join('')

// Every timestamp is milliseconds since 1970 in a BIGINT, read back as a JavaScript number.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    referral_code TEXT NOT NULL UNIQUE,
    referred_by BIGINT REFERENCES users(id),
    created_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS users_by_referrer ON users(referred_by);
  -- username: chosen once, kept in lower case, and works as a referral code alongside referral_code.
  -- totp_*: Google Authenticator. The key is there from setup, but only counts once totp_enabled_at is set.
  ALTER TABLE users
    ADD COLUMN IF NOT EXISTS username TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS totp_secret TEXT,
    ADD COLUMN IF NOT EXISTS totp_enabled_at BIGINT,
    ADD COLUMN IF NOT EXISTS totp_last_step BIGINT,
    ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

  CREATE TABLE IF NOT EXISTS recovery_codes (
    user_id BIGINT NOT NULL REFERENCES users(id),
    code_hash TEXT NOT NULL,
    PRIMARY KEY (user_id, code_hash)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    expires_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    expires_at BIGINT NOT NULL
  );

  -- pending: awaiting payment    paid: certificate issued
  -- review:  money received but shares could not be allotted; needs a person
  -- expired: never paid          failed: checkout could not be opened
  -- cancelled: closed by the buyer before paying
  CREATE TABLE IF NOT EXISTS orders (
    tx_ref TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    holder_name TEXT NOT NULL,
    units INTEGER NOT NULL CHECK (units > 0),
    price_usd_cents INTEGER NOT NULL,
    currency TEXT NOT NULL,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    status TEXT NOT NULL CHECK (status IN ('pending','paid','review','expired','failed','cancelled')),
    review_reason TEXT,
    payment_link TEXT,
    flw_transaction_id TEXT UNIQUE,
    held_until BIGINT NOT NULL,
    created_at BIGINT NOT NULL,
    settled_at BIGINT
  );
  -- Upgrades a table made before buyers could cancel.
  DO $$ BEGIN
    IF NOT EXISTS (
      SELECT FROM pg_constraint
      WHERE conrelid = 'orders'::regclass AND conname = 'orders_status_check' AND pg_get_constraintdef(oid) LIKE '%cancelled%'
    ) THEN
      ALTER TABLE orders
        DROP CONSTRAINT IF EXISTS orders_status_check,
        ADD CONSTRAINT orders_status_check CHECK (status IN ('pending','paid','review','expired','failed','cancelled'));
    END IF;
  END $$;
  -- Each version of the Shareholders' Agreement. Buyers accept the active one, if there is one.
  CREATE TABLE IF NOT EXISTS agreements (
    version TEXT PRIMARY KEY,
    pdf BYTEA NOT NULL,
    sha256 TEXT NOT NULL,
    active BOOLEAN NOT NULL,
    added_at BIGINT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS agreements_one_active ON agreements(active) WHERE active;
  -- Set when the buyer accepted an agreement, which happens as the order is created.
  ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS address TEXT,
    ADD COLUMN IF NOT EXISTS agreement_version TEXT REFERENCES agreements(version),
    ADD COLUMN IF NOT EXISTS paid_with_earnings BOOLEAN NOT NULL DEFAULT FALSE;
  CREATE INDEX IF NOT EXISTS orders_by_user ON orders(user_id, created_at);
  CREATE INDEX IF NOT EXISTS orders_by_status ON orders(status, created_at);

  CREATE TABLE IF NOT EXISTS certificates (
    number INTEGER PRIMARY KEY,
    tx_ref TEXT NOT NULL UNIQUE REFERENCES orders(tx_ref),
    user_id BIGINT NOT NULL REFERENCES users(id),
    holder_name TEXT NOT NULL,
    units INTEGER NOT NULL,
    is_test BOOLEAN NOT NULL,
    issued_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS certificates_by_user ON certificates(user_id);

  -- due: part of the referrer's balance    paid: sent before withdrawals existed    void: the purchase was refunded or reversed
  -- level: 1 for the buyer's direct referrer, 2 for the person who referred them, and so on
  CREATE TABLE IF NOT EXISTS commissions (
    tx_ref TEXT NOT NULL REFERENCES orders(tx_ref),
    referrer_id BIGINT NOT NULL REFERENCES users(id),
    currency TEXT NOT NULL,
    amount_minor BIGINT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('due','paid','void')),
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    level SMALLINT NOT NULL DEFAULT 1 CHECK (level > 0),
    PRIMARY KEY (tx_ref, level)
  );
  -- Upgrades a table made when only direct referrers earned. Its rows keep their amounts, as level 1.
  DO $$ BEGIN
    IF NOT EXISTS (
      SELECT FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'commissions' AND column_name = 'level'
    ) THEN
      ALTER TABLE commissions
        ADD COLUMN level SMALLINT NOT NULL DEFAULT 1 CHECK (level > 0),
        DROP CONSTRAINT commissions_pkey,
        ADD PRIMARY KEY (tx_ref, level);
    END IF;
  END $$;
  CREATE INDEX IF NOT EXISTS commissions_by_referrer ON commissions(referrer_id, created_at);

  -- requested: waiting for TagMi to send it    paid: sent    rejected: returned to the balance
  CREATE TABLE IF NOT EXISTS withdrawals (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    currency TEXT NOT NULL,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    bank_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    account_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('requested','paid','rejected')),
    note TEXT,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL
  );
  -- The admin who marked it paid or rejected. Empty when that was done with the command.
  ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS handled_by BIGINT REFERENCES users(id);
  CREATE INDEX IF NOT EXISTS withdrawals_by_user ON withdrawals(user_id, created_at);
  CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_one_open ON withdrawals(user_id, currency) WHERE status = 'requested';

  -- Equity given by an admin rather than bought. Removing it fills in the removed_ columns and keeps the row.
  CREATE TABLE IF NOT EXISTS allocations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    units INTEGER NOT NULL CHECK (units > 0),
    reason TEXT NOT NULL,
    added_by BIGINT NOT NULL REFERENCES users(id),
    created_at BIGINT NOT NULL,
    removed_at BIGINT,
    removed_by BIGINT REFERENCES users(id),
    remove_reason TEXT
  );
  CREATE INDEX IF NOT EXISTS allocations_by_user ON allocations(user_id);

  -- Shared by every server instance, so limits hold however many are running.
  CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    hits INTEGER NOT NULL,
    reset_at BIGINT NOT NULL
  );
`

/** The same small interface over a node-postgres client and over PGlite. */
function wrap(run) {
  return {
    query: async (sql, params) => (await run(sql, params)).rows,
    one: async (sql, params) => (await run(sql, params)).rows[0],
    run: async (sql, params) => {
      const result = await run(sql, params)
      return result.rowCount ?? result.affectedRows ?? 0
    },
  }
}

// The database refuses a login past its connection limit. When several servers start at once,
// waiting a moment for one to free up beats failing the request.
async function withRetry(open) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await open()
    } catch (error) {
      const full = error.code === '53300' || error.code === '53400'
      if (!full || attempt === 12) throw error
      await new Promise(resolve => setTimeout(resolve, Math.min(800, 100 * 2 ** attempt) * (0.5 + Math.random())))
    }
  }
}

async function connectPostgres(url) {
  const { default: pg } = await import('pg')
  pg.types.setTypeParser(pg.types.builtins.INT8, Number)
  pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number)
  // DigitalOcean's certificate isn't in Node's trust store. The connection is still encrypted.
  const pool = new pg.Pool({
    connectionString: url.replace(/[?&]sslmode=[^&]*/, ''),
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
    // Vercel may run many copies at once and the database allows few connections, so each copy
    // keeps one and queues its own requests behind it.
    max: Number(process.env.DATABASE_POOL_MAX) || (process.env.VERCEL ? 1 : 5),
    // Hand a connection back quickly so another copy can use it.
    idleTimeoutMillis: process.env.VERCEL ? 1_000 : 10_000,
  })
  const connect = () => withRetry(() => pool.connect())
  if (process.env.VERCEL) {
    // Closes idle connections before Vercel suspends the function, so they don't pile up on the database.
    const { attachDatabasePool } = await import('@vercel/functions')
    attachDatabasePool(pool)
  }
  const withClient = async fn => {
    const client = await connect()
    try {
      return await fn(client)
    } finally {
      client.release()
    }
  }
  return {
    ...wrap((sql, params) => withClient(client => client.query(sql, params))),
    exec: sql => withClient(client => client.query(sql)),
    async transaction(fn) {
      const client = await connect()
      try {
        await client.query('BEGIN')
        const result = await fn(wrap((sql, params) => client.query(sql, params)))
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {})
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}

/** An embedded PostgreSQL for development and tests: a folder on disk, or memory when path is empty. */
async function connectPglite(path) {
  const { PGlite, types } = await import('@electric-sql/pglite')
  if (path) mkdirSync(path, { recursive: true })
  const db = new PGlite(path || undefined, { parsers: { [types.INT8]: Number, [types.NUMERIC]: Number } })
  return {
    ...wrap((sql, params) => db.query(sql, params)),
    exec: sql => db.exec(sql),
    transaction: fn => db.transaction(tx => fn(wrap((sql, params) => tx.query(sql, params)))),
    close: () => db.close(),
  }
}

export async function openDatabase(location) {
  return /^postgres(ql)?:\/\//.test(location) ? connectPostgres(location) : connectPglite(location)
}

export async function migrate(db) {
  await db.exec(SCHEMA)
}

/**
 * Serialises everything that hands out units, allocations, certificate numbers or referral earnings, across every server instance.
 * Call first thing inside a transaction; the lock is released when it ends.
 */
export const lockStock = tx => tx.query('SELECT pg_advisory_xact_lock(7319)')

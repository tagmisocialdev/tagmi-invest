/** Keeps express-rate-limit counts in the database, so every server instance shares them. */
export class DatabaseStore {
  constructor(db, prefix) {
    this.db = db
    this.prefix = prefix
  }

  init({ windowMs }) {
    this.windowMs = windowMs
  }

  async increment(key) {
    const now = Date.now()
    // A window that has ended starts again from one hit.
    const { hits, reset_at: resetAt } = await this.db.one(
      `INSERT INTO rate_limits AS r VALUES ($1, 1, $2)
       ON CONFLICT (key) DO UPDATE SET
         hits = CASE WHEN r.reset_at <= $3 THEN 1 ELSE r.hits + 1 END,
         reset_at = CASE WHEN r.reset_at <= $3 THEN $2 ELSE r.reset_at END
       RETURNING hits, reset_at`,
      [this.prefix + key, now + this.windowMs, now],
    )
    if (Math.random() < 0.01) await this.db.run('DELETE FROM rate_limits WHERE reset_at <= $1', [now])
    return { totalHits: hits, resetTime: new Date(resetAt) }
  }

  async decrement(key) {
    await this.db.run('UPDATE rate_limits SET hits = GREATEST(hits - 1, 0) WHERE key = $1', [this.prefix + key])
  }

  async resetKey(key) {
    await this.db.run('DELETE FROM rate_limits WHERE key = $1', [this.prefix + key])
  }
}

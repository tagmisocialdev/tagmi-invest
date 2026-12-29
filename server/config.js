/** Its problems name settings but never include their values, so they are safe to show. */
export class ConfigError extends Error {
  constructor(problems) {
    super(`Invalid configuration:\n- ${problems.join('\n- ')}`)
    this.name = 'ConfigError'
    this.problems = problems
  }
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production'
  // Collected rather than thrown one by one, so everything can be fixed in one go.
  const problems = []
  const number = (key, fallback) => {
    const raw = env[key]
    if (raw === undefined || raw === '') return fallback
    const value = Number(raw)
    if (Number.isFinite(value) && value >= 0) return value
    problems.push(`${key} must be a non-negative number`)
    return fallback
  }
  const integer = (key, fallback) => {
    const value = number(key, fallback)
    if (value === null || Number.isInteger(value)) return value
    problems.push(`${key} must be a whole number`)
    return fallback
  }

  const flag = key => {
    if (!['', 'true', 'false', undefined].includes(env[key])) problems.push(`${key} must be true or false`)
    return env[key] === 'true'
  }

  // The address is easily entered without https://, and the live site is always served over it.
  let appUrl = (env.APP_URL || '').trim().replace(/\/+$/, '')
  if (production && appUrl && !appUrl.includes('://')) appUrl = `https://${appUrl}`

  const ngnRate = number('USD_NGN_RATE', 0)
  const config = {
    production,
    port: integer('PORT', 8787),
    appUrl: appUrl || 'http://localhost:5173',
    // A postgres:// URL, or a folder for the embedded database used in development.
    database: env.DATABASE_URL || 'data/tagmi',
    // Vercel puts one proxy in front of the app.
    trustProxy: integer('TRUST_PROXY_HOPS', env.VERCEL ? 1 : 0),
    cronSecret: env.CRON_SECRET || '',
    rates: { USD: 1, ...(ngnRate > 0 && { NGN: ngnRate }) },
    referralsEnabled: flag('REFERRALS_ENABLED'),
    unitsSoldOffline: integer('UNITS_SOLD_OFFLINE', 0),
    firstCertificateNumber: integer('FIRST_CERTIFICATE_NUMBER', null),
    flutterwave: {
      secretKey: env.FLW_SECRET_KEY || '',
      // A space or new line picked up when pasting it would make every webhook fail.
      webhookHash: (env.FLW_WEBHOOK_HASH || '').trim(),
      baseUrl: env.FLW_BASE_URL || 'https://api.flutterwave.com/v3',
    },
    smtpUrl: env.SMTP_URL || '',
    mailFrom: env.MAIL_FROM || '',
    supportEmail: env.SUPPORT_EMAIL || '',
  }
  // Anything bought without a live key is play money, so its certificate must say so.
  config.testPayments = Boolean(env.FLW_BASE_URL) || /TEST/i.test(config.flutterwave.secretKey)

  if (production) {
    if (!appUrl) problems.push('APP_URL is required (the public https:// address)')
    else if (!appUrl.startsWith('https://')) problems.push('APP_URL must be the public https:// address')
    if (!config.flutterwave.secretKey) problems.push('FLW_SECRET_KEY is required')
    if (!config.flutterwave.webhookHash) problems.push('FLW_WEBHOOK_HASH is required')
    if (!env.DATABASE_URL) problems.push('DATABASE_URL is required (the postgres:// connection string)')
    if (env.VERCEL && !config.cronSecret) problems.push('CRON_SECRET is required on Vercel, for the payment check that runs on a schedule')
    if (env.FLW_BASE_URL) problems.push('FLW_BASE_URL is for local testing only')
    // These two depend on certificates issued by hand, so there is no safe default.
    if (!env.FIRST_CERTIFICATE_NUMBER || Number(env.FIRST_CERTIFICATE_NUMBER) === 0) problems.push('FIRST_CERTIFICATE_NUMBER is required (one more than the last number already issued)')
    if (!env.UNITS_SOLD_OFFLINE) problems.push('UNITS_SOLD_OFFLINE is required (use 0 if none)')
  }
  if (problems.length) throw new ConfigError(problems)
  config.firstCertificateNumber ||= 1
  return config
}

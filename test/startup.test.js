import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { ConfigError, loadConfig } from '../server/config.js'

const live = {
  NODE_ENV: 'production',
  VERCEL: '1',
  APP_URL: 'https://invest.example',
  DATABASE_URL: 'postgres://user:hidden@db.example/live',
  CRON_SECRET: 'cron',
  FLW_SECRET_KEY: 'key',
  FLW_WEBHOOK_HASH: 'hash',
  UNITS_SOLD_OFFLINE: '0',
  FIRST_CERTIFICATE_NUMBER: '1',
}
const problemsWith = changes => {
  try {
    loadConfig({ ...live, ...changes })
    return []
  } catch (error) {
    assert.ok(error instanceof ConfigError)
    return error.problems
  }
}

test('complete live settings are accepted', () => {
  assert.deepEqual(problemsWith({}), [])
})

test('the live address works without https:// or with stray spaces, but not over http', () => {
  for (const APP_URL of ['https://invest.example', 'invest.example', ' https://invest.example/ ']) {
    assert.equal(loadConfig({ ...live, APP_URL }).appUrl, 'https://invest.example')
  }
  assert.deepEqual(problemsWith({ APP_URL: 'http://invest.example' }), ['APP_URL must be the public https:// address'])
  assert.deepEqual(problemsWith({ APP_URL: '' }), ['APP_URL is required (the public https:// address)'])
})

test('every wrong setting is named at once, without its value', () => {
  const problems = problemsWith({ UNITS_SOLD_OFFLINE: '1,000', FIRST_CERTIFICATE_NUMBER: '2.5', REFERRALS_ENABLED: 'yes', CRON_SECRET: '' })
  assert.deepEqual(problems.map(problem => problem.split(' ')[0]).sort(), [
    'CRON_SECRET', 'FIRST_CERTIFICATE_NUMBER', 'REFERRALS_ENABLED', 'UNITS_SOLD_OFFLINE',
  ])
  assert.doesNotMatch(problems.join(), /1,000|2\.5|yes/)
  assert.equal(problemsWith({ FIRST_CERTIFICATE_NUMBER: '0' }).length, 1)
})

test('the Vercel function answers 503 naming the settings when it cannot start', async t => {
  const before = { ...process.env }
  t.after(() => {
    for (const key of Object.keys(process.env)) if (!(key in before)) delete process.env[key]
    Object.assign(process.env, before)
  })
  Object.assign(process.env, live, { FLW_SECRET_KEY: '' })
  t.mock.method(console, 'error', () => {})
  const { default: handler } = await import('../api/index.js')
  const server = createServer(handler).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise(resolve => server.once('listening', resolve))
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/offering`)
  assert.equal(response.status, 503)
  const text = await response.text()
  assert.deepEqual(JSON.parse(text).reason, ['FLW_SECRET_KEY is required'])
  assert.doesNotMatch(text, /hidden|postgres/)
})

test('spaces around a pasted webhook hash are ignored', () => {
  assert.equal(loadConfig({ ...live, FLW_WEBHOOK_HASH: ' hash\n' }).flutterwave.webhookHash, 'hash')
})

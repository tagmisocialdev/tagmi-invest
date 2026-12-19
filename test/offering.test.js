import assert from 'node:assert/strict'
import { test } from 'node:test'
import { commissionMinor, costMinor, formatEquity, parseMoney, parseUnits, priceAt, projectedCents, unitsForBudget } from '../shared/offering.js'

const rates = { USD: 1, NGN: 1533.37 }

test('equity keeps enough precision for a single unit', () => {
  assert.equal(formatEquity(1), '0.001%')
  assert.equal(formatEquity(15_000), '15%')
})

test('only whole, positive-looking units are accepted', () => {
  assert.equal(parseUnits('1,250'), 1250)
  for (const bad of ['', '1.5', '-3', '1e3', 'ten', null]) assert.equal(parseUnits(bad), null)
})

test('money parses to minor units', () => {
  assert.equal(parseMoney('$1,234.5'), 123450)
  assert.equal(parseMoney('0.07'), 7)
  for (const bad of ['', '1.234', '-1', 'abc']) assert.equal(parseMoney(bad), null)
})

test('a budget buys the most units it can cover, in either currency', () => {
  for (const currency of ['USD', 'NGN']) {
    for (let units = 1; units <= 10_000; units += 37) {
      const cost = costMinor(units, currency, rates, 500)
      assert.equal(unitsForBudget(cost, currency, rates, 500), units)
      assert.equal(unitsForBudget(cost - 1, currency, rates, 500), units - 1)
    }
  }
})

test('commission matches the published examples', () => {
  for (const [purchase, commission] of [[5_000, 900], [50_000, 9_000], [100_000, 18_000], [5, 0.9], [100, 18]]) {
    assert.equal(commissionMinor(purchase * 100), commission * 100)
  }
})

test('the price returns to $30 at midnight in Lagos on 1 January 2027', () => {
  assert.equal(priceAt(Date.parse('2026-12-31T22:59:59.999Z')), 500)
  assert.equal(priceAt(Date.parse('2026-12-31T23:00:00.000Z')), 3_000)
  assert.deepEqual([500, 3_000].map(projectedCents), [1_125, 6_750])
})

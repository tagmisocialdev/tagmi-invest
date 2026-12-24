import assert from 'node:assert/strict'
import { test } from 'node:test'
import { commissionMinor, costMinor, formatEquity, parseMoney, parseUnits, priceAt, projectedCents, unitsForBudget } from '../shared/offering.js'

const rates = { USD: 1, NGN: 1533.37 }

test('equity keeps enough precision for a single unit', () => {
  assert.equal(formatEquity(1), '0.0001%')
  assert.equal(formatEquity(150_000), '15%')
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

test('commission is 10%, 7% and 3% by level', () => {
  for (const [purchase, ...levels] of [[7_500, 750, 525, 225], [100_000, 10_000, 7_000, 3_000], [5, 0.5, 0.35, 0.15], [100, 10, 7, 3]]) {
    assert.deepEqual([1, 2, 3].map(level => commissionMinor(purchase * 100, level)), levels.map(amount => Math.round(amount * 100)))
  }
})

test('the price becomes $10 at midnight in Lagos on 1 January 2027', () => {
  assert.equal(priceAt(Date.parse('2026-12-31T22:59:59.999Z')), 500)
  assert.equal(priceAt(Date.parse('2026-12-31T23:00:00.000Z')), 1_000)
  assert.deepEqual([500, 1_000].map(projectedCents), [1_125, 2_250])
})

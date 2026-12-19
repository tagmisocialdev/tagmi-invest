import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unitsProblem } from '../shared/offering.js'
import { caretAfter, formatTyped, nearestStop, sliderStops } from '../src/lib/number.js'

test('numbers gain separators as they are typed', () => {
  assert.equal(formatTyped('1234567'), '1,234,567')
  assert.equal(formatTyped('1,2345'), '12,345')
  assert.equal(formatTyped('007'), '7')
  assert.equal(formatTyped(''), '')
  assert.equal(formatTyped('₦500000.505', 2), '500,000.50')
  assert.equal(formatTyped('.5', 2), '0.5')
})

test('a pasted decimal never becomes a larger whole number', () => {
  assert.equal(formatTyped('1.5'), '1')
  for (const bad of ['1e3', '-5', 'ten']) assert.equal(formatTyped(bad), null)
})

test('the caret stays after the digit just typed', () => {
  assert.equal(caretAfter('1,234', 2), 3)
  assert.equal(caretAfter('12,345', 5), 6)
  assert.equal(caretAfter('1,234', 0), 0)
})

test('the slider always ends at the most that can be bought', () => {
  for (const max of [1, 7, 10, 9_999, 10_000]) {
    const stops = sliderStops(max)
    assert.equal(stops.at(-1), max)
    assert.equal(new Set(stops).size, stops.length)
    assert.equal(nearestStop(stops, max), stops.length - 1)
    assert.equal(nearestStop(stops, 0), 0)
  }
})

test('buyers are told why an amount is not possible', () => {
  assert.equal(unitsProblem(10, 15_000), null)
  assert.match(unitsProblem(10_001, 15_000), /10,000 units/)
  assert.equal(unitsProblem(5, 1), 'Only 1 unit left.')
  assert.match(unitsProblem(null, 5), /whole number/)
  assert.match(unitsProblem(1, 0), /No units/)
})

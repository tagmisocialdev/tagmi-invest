const MAX_DIGITS = 12

/**
 * Formats text as it is typed: "1234567" becomes "1,234,567".
 * Returns null for text that isn't a number, so the keystroke or paste can be ignored.
 */
export function formatTyped(text, decimals = 0) {
  if (/[^\d.,\s$₦]/.test(text)) return null
  const [whole, ...rest] = text.replace(/[^\d.]/g, '').split('.')
  if (whole.length > MAX_DIGITS) return null
  const digits = whole.replace(/^0+(?=\d)/, '')
  const grouped = digits.replace(/\B(?=(\d{3})+$)/g, ',')
  if (!decimals || !rest.length) return grouped
  return `${grouped || '0'}.${rest.join('').slice(0, decimals)}`
}

/** Where the caret belongs after formatting: past the same number of digits as before. */
export function caretAfter(formatted, significant) {
  let seen = 0
  for (let i = 0; i < formatted.length; i++) {
    if (seen >= significant) return i
    if (formatted[i] !== ',') seen++
  }
  return formatted.length
}

// Slider stops are spaced by feel, so 5 and 5,000 are equally easy to reach.
const STOPS = [
  1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750,
  1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000,
]
export const sliderStops = max => [...STOPS.filter(stop => stop < max), max]

export function nearestStop(stops, units) {
  const next = stops.findIndex(stop => stop > units)
  return next === -1 ? stops.length - 1 : Math.max(0, next - 1)
}

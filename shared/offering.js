// Single source of truth for the offering. Used by the calculator in the browser and,
// authoritatively, by the server when it prices an order. All money is in minor units.

export const TOTAL_UNITS = 1_000_000
export const INVESTOR_UNITS = 150_000
export const MAX_UNITS_PER_ORDER = 10_000
// Price per unit in US cents, oldest first. Each price applies from its date until the next one.
const PRICES = [
  { from: '2026-01-01T00:00:00+01:00', usdCents: 500 },
  { from: '2027-01-01T00:00:00+01:00', usdCents: 1_000 }, // midnight in Lagos
]
const PROJECTED_GROWTH_PERCENT = 125
// What each referrer above a buyer earns: whoever invited them, then that person's inviter, and so on.
export const REFERRAL_PERCENTS = [10, 7, 3]
/** The smallest referral withdrawal, because every one is a bank transfer made by a person. */
export const MIN_WITHDRAWAL_MINOR = { NGN: 100_000, USD: 1_000 }
/** The company whose shares are sold. Certificates and agreements are issued in this name. */
export const COMPANY_NAME = 'TagMi Social Limited'
export const COMPANY_NUMBER = 'RC 9575103'

export function priceAt(time = Date.now()) {
  return (PRICES.findLast(({ from }) => Date.parse(from) <= time) ?? PRICES[0]).usdCents
}

/** The Investor Information Document's 3-month projection for a unit bought at this price. */
export function projectedCents(priceCents) {
  return Math.round(priceCents * (1 + PROJECTED_GROWTH_PERCENT / 100))
}

export function equityPercent(units) {
  return (units / TOTAL_UNITS) * 100
}

export function formatEquity(units) {
  return `${equityPercent(units).toLocaleString('en-US', { maximumFractionDigits: 4 })}%`
}

/** Whole units only: returns an integer, or null when the text isn't one. */
export function parseUnits(value) {
  const text = String(value ?? '').replace(/[,\s]/g, '')
  if (!/^\d{1,9}$/.test(text)) return null
  return Number(text)
}

/** Parses "1,234.56" into minor units, or null. */
export function parseMoney(value) {
  const text = String(value ?? '').replace(/[,\s$₦]/g, '')
  const match = /^(\d{1,12})(?:\.(\d{0,2}))?$/.exec(text)
  if (!match) return null
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

/** rates maps a currency to how many of it one US dollar costs, e.g. { USD: 1, NGN: 1500 }. */
export function costMinor(units, currency, rates, priceCents) {
  const rate = rates[currency]
  if (!rate) throw new Error(`Unsupported currency: ${currency}`)
  return Math.ceil(Number((units * priceCents * rate).toFixed(4)))
}

export function unitsForBudget(budgetMinor, currency, rates, priceCents) {
  let units = Math.floor(budgetMinor / (priceCents * rates[currency]))
  // Guard against floating point and round-up at the boundary.
  while (costMinor(units + 1, currency, rates, priceCents) <= budgetMinor) units++
  while (units > 0 && costMinor(units, currency, rates, priceCents) > budgetMinor) units--
  return units
}

export function formatMoney(minor, currency) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100)
}

export function formatUnits(units, noun = true) {
  const number = units.toLocaleString('en-US')
  return noun ? `${number} ${units === 1 ? 'unit' : 'units'}` : number
}

/** What the referrer at this level (1 is direct) earns on a purchase, rounded down to a whole cent or kobo. */
export function commissionMinor(purchaseMinor, level) {
  return Math.floor((purchaseMinor * REFERRAL_PERCENTS[level - 1]) / 100)
}

/** Why this many units can't be bought right now, or null when they can. */
export function unitsProblem(units, available) {
  const max = Math.min(MAX_UNITS_PER_ORDER, available)
  if (max === 0) return 'No units are available right now.'
  if (units === null) return 'Enter a whole number of units.'
  if (units < 1) return 'The minimum is 1 unit.'
  if (units > max) {
    return max < MAX_UNITS_PER_ORDER
      ? `Only ${formatUnits(max)} left.`
      : `The most you can buy in one order is ${formatUnits(max)}.`
  }
  return null
}

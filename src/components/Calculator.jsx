import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  INVESTOR_UNITS, costMinor, formatEquity, formatMoney, formatUnits, parseMoney, parseUnits, priceAt, projectedCents,
  unitsForBudget, unitsProblem,
} from '../../shared/offering.js'
import { useApi } from '../lib/hooks.js'
import { formatTyped } from '../lib/number.js'
import NumberInput from './NumberInput.jsx'
import Segmented from './Segmented.jsx'
import { QuickPicks, UnitSlider, UnitStepper } from './UnitPicker.jsx'

// A null futureCents follows the projection.
const DEFAULTS = { mode: 'units', text: '10', currency: 'USD', futureCents: null }
const MODES = [{ value: 'units', label: 'By units' }, { value: 'budget', label: 'By budget' }]

const budgetText = minor => formatTyped((minor / 100).toFixed(minor % 100 ? 2 : 0), 2)

/** Everything the calculator shows, worked out from what was entered. */
function calculate({ mode, text, currency }, futureCents, price, rates, available) {
  const budget = mode === 'budget' ? parseMoney(text) : null
  let units
  let problem
  if (mode === 'units') {
    units = parseUnits(text)
    problem = unitsProblem(units, available)
  } else {
    units = budget === null ? null : unitsForBudget(budget, currency, rates, price)
    if (budget === null) problem = 'Enter an amount.'
    else if (units < 1) problem = `One unit costs ${formatMoney(costMinor(1, currency, rates, price), currency)}.`
    else problem = unitsProblem(units, available)
  }
  if (problem) return { units, problem }

  const cost = costMinor(units, currency, rates, price)
  const future = Math.round(units * futureCents * rates[currency])
  return { units, problem: null, cost, future, gain: future - cost, leftOver: budget === null ? 0 : budget - cost }
}

function Outcome({ result, futureCents, price, money }) {
  if (result.problem) return <p className="calc-outcome">&nbsp;</p>
  const { gain, future } = result
  const percent = Math.abs((futureCents / price - 1) * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })
  return (
    <p className="calc-outcome">
      Your stake would be worth <strong>{money(future)}</strong>{' '}
      {gain === 0 ? '(no change)' : `(${gain > 0 ? 'gain' : 'loss'} of ${money(Math.abs(gain))}, ${percent}%)`}
    </p>
  )
}

export default function Calculator() {
  // The calculator still works on the published price if live availability can't be loaded.
  const { data: offering } = useApi('/offering')
  const [input, setInput] = useState(DEFAULTS)
  const update = change => setInput(previous => ({ ...previous, ...change }))

  const rates = offering?.rates ?? { USD: 1 }
  const available = offering?.unitsAvailable ?? INVESTOR_UNITS
  const price = offering?.priceUsdCents ?? priceAt()
  const projected = projectedCents(price)
  const { mode, text, currency } = input
  const futureCents = input.futureCents ?? projected
  const result = calculate(input, futureCents, price, rates, available)
  const { units, problem } = result
  const money = minor => formatMoney(minor, currency)

  const setUnits = value => update({
    text: mode === 'units' ? formatUnits(value, false) : budgetText(costMinor(value, currency, rates, price)),
  })
  const switchMode = next => {
    const current = problem ? 1 : units
    if (next !== mode) {
      update({ mode: next, text: next === 'units' ? formatUnits(current, false) : budgetText(costMinor(current, currency, rates, price)) })
    }
  }
  const switchCurrency = next => update({
    currency: next,
    ...(mode === 'budget' && !problem && { text: budgetText(costMinor(units, next, rates, price)) }),
  })

  let message = offering ? `${formatUnits(available)} available` : ' '
  if (mode === 'budget' && !problem) {
    message = `Buys ${formatUnits(units)}${result.leftOver ? `, with ${money(result.leftOver)} left over` : ''}`
  }

  return (
    <div className="calc-card" id="calculator">
      <div className="cc-header calc-head">
        <h3 className="cc-title">Calculate your stake</h3>
        <button type="button" className="calc-reset" onClick={() => setInput(DEFAULTS)}>Reset</button>
      </div>

      <div className="calc-toggles">
        <Segmented label="Calculate by" options={MODES} value={mode} onChange={switchMode} />
        {Object.keys(rates).length > 1 && (
          <Segmented label="Currency" options={Object.keys(rates).map(code => ({ value: code, label: code }))} value={currency} onChange={switchCurrency} />
        )}
      </div>

      <label className="cc-pts-label" htmlFor="calc-amount">{mode === 'units' ? 'How many units?' : `Your budget (${currency})`}</label>
      {mode === 'units' ? (
        <UnitStepper
          id="calc-amount" text={text} units={units} available={available}
          onText={next => update({ text: next })} onUnits={setUnits}
          invalid={Boolean(problem)} describedBy="calc-message"
        />
      ) : (
        <div className="stepper" data-invalid={Boolean(problem) || undefined}>
          <NumberInput
            id="calc-amount" decimals={2} value={text} onValueChange={next => update({ text: next })}
            aria-invalid={Boolean(problem)} aria-describedby="calc-message"
          />
        </div>
      )}
      <p id="calc-message" className={`calc-message${problem ? ' bad' : ''}`} aria-live="polite">{problem ?? message}</p>

      {available > 0 && (
        <>
          <QuickPicks units={units} available={available} onUnits={setUnits} />
          <UnitSlider units={units} available={available} onUnits={setUnits} />
        </>
      )}

      <div className="cc-results">
        <div className="cc-result-box"><span className="cc-result-label">You pay</span><span className="cc-result-amount">{problem ? '–' : money(result.cost)}</span></div>
        <div className="cc-result-box"><span className="cc-result-label">You own</span><span className="cc-result-amount lime-text">{problem ? '–' : formatEquity(units)}</span></div>
      </div>

      {problem
        ? <button type="button" className="btn-primary lg p-wide" disabled>Buy units</button>
        : <Link className="btn-primary lg p-wide" to={`/invest?units=${units}&currency=${currency}`}>Buy {formatUnits(units)} for {money(result.cost)}</Link>}

      <div className="calc-scenario">
        <label htmlFor="calc-future"><span>What if a unit becomes worth</span><strong>{formatMoney(futureCents, 'USD')}</strong></label>
        <input
          id="calc-future" type="range" className="cc-slider" min={0} max={projected} step={25}
          aria-valuetext={formatMoney(futureCents, 'USD')}
          value={futureCents} onChange={event => update({ futureCents: Number(event.target.value) })}
        />
        <div className="cc-slider-labels"><span>$0 (total loss)</span><span>{formatMoney(projected, 'USD')} (TagMi projection)</span></div>
        <Outcome result={result} futureCents={futureCents} price={price} money={money} />
      </div>
      <p className="cc-footnote">
        {formatMoney(price, 'USD')} per unit. {formatMoney(projected, 'USD')} is the 3-month projection in the Investor Information Document. It is not guaranteed, and you could lose the money you invest.
      </p>
    </div>
  )
}

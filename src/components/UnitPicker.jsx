import { MAX_UNITS_PER_ORDER, formatUnits } from '../../shared/offering.js'
import { nearestStop, sliderStops } from '../lib/number.js'
import NumberInput from './NumberInput.jsx'

const QUICK_PICKS = [10, 50, 100, 500, 1000]

/** A typed amount with one-unit buttons on either side. */
export function UnitStepper({ id, text, units, available, onText, onUnits, invalid, describedBy }) {
  const max = Math.min(MAX_UNITS_PER_ORDER, available)
  const current = units ?? 0
  return (
    <div className="stepper" data-invalid={invalid || undefined}>
      <button type="button" aria-label="One unit fewer" disabled={current <= 1} onClick={() => onUnits(Math.min(max, current - 1))}>−</button>
      <NumberInput id={id} value={text} onValueChange={onText} aria-invalid={invalid} aria-describedby={describedBy} />
      <button type="button" aria-label="One unit more" disabled={current >= max} onClick={() => onUnits(current + 1)}>+</button>
    </div>
  )
}

export function QuickPicks({ units, available, onUnits }) {
  const max = Math.min(MAX_UNITS_PER_ORDER, available)
  return (
    <div className="quick-picks" role="group" aria-label="Quick amounts">
      {QUICK_PICKS.filter(pick => pick <= max).map(pick => (
        <button type="button" key={pick} aria-label={formatUnits(pick)} aria-pressed={pick === units} onClick={() => onUnits(pick)}>
          {formatUnits(pick, false)}
        </button>
      ))}
    </div>
  )
}

export function UnitSlider({ units, available, onUnits }) {
  const max = Math.min(MAX_UNITS_PER_ORDER, available)
  const stops = sliderStops(max)
  const index = nearestStop(stops, units ?? 1)
  return (
    <div className="cc-slider-wrap">
      <input
        type="range" className="cc-slider" aria-label="Units" aria-valuetext={formatUnits(units ?? 1)}
        min={0} max={stops.length - 1} value={index}
        onChange={event => onUnits(stops[Number(event.target.value)])}
      />
      <div className="cc-slider-labels"><span>1</span><span>{formatUnits(max)} max</span></div>
    </div>
  )
}

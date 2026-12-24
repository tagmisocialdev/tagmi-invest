import { INVESTOR_UNITS, TOTAL_UNITS, formatEquity, formatUnits } from '../../../shared/offering.js'
import Calculator from '../Calculator.jsx'

const SHARES = [
  ['split-investors', 'Investors', INVESTOR_UNITS],
  ['split-company', 'Founders & team', TOTAL_UNITS - INVESTOR_UNITS],
]

export default function EquitySection() {
  return (
    <section className="section equity">
      <div className="equity-intro">
        <h2>See what you would own</h2>
        <p className="lead">The company is divided into {formatUnits(TOTAL_UNITS)}. Work out your part of them with the calculator.</p>
        <div className="split">
          <div className="split-bar" aria-hidden="true">
            {SHARES.map(([tone, label, units]) => <span key={label} className={tone} style={{ flexGrow: units }} />)}
          </div>
          <dl>
            {SHARES.map(([, label, units]) => <div key={label}><dt>{label}</dt><dd>{formatEquity(units)}</dd><dd>{formatUnits(units)}</dd></div>)}
          </dl>
        </div>
      </div>
      <Calculator />
    </section>
  )
}

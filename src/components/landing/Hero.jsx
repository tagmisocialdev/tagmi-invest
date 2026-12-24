import { Link } from 'react-router-dom'
import { INVESTOR_UNITS, formatEquity, formatMoney, formatUnits, priceAt } from '../../../shared/offering.js'
import { InvestorDocLink } from '../InvestorDocument.jsx'
import StakeArt from './StakeArt.jsx'

const FACTS = [
  [formatMoney(priceAt(), 'USD'), 'per unit'],
  [formatUnits(INVESTOR_UNITS, false), 'units for investors'],
  [formatEquity(INVESTOR_UNITS), 'of the company'],
]

export default function Hero() {
  return (
    <section className="section hero" id="home">
      <div>
        <h1>Own a stake in the future of <span className="lime-text">creator tech</span></h1>
        <p className="hero-sub">
          Buy units online from {formatMoney(priceAt(), 'USD')} and get your share certificate as soon as your payment is confirmed.
        </p>
        <div className="hero-actions">
          <Link to="/invest" className="btn-primary lg">Buy units</Link>
          <a href="#calculator" className="btn-ghost lg">Calculate your stake</a>
        </div>
        <InvestorDocLink className="link-button hero-doc">Read the investor document first</InvestorDocLink>
      </div>
      <div className="hero-art"><StakeArt /></div>
      <dl className="facts">
        {FACTS.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </section>
  )
}

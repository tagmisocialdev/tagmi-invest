import { formatEquity, formatUnits } from '../../../shared/offering.js'
import Icon from '../Icon.jsx'

// Fill in each url once the app is listed; until then the button reads "Coming soon".
const STORES = [
  { name: 'Google Play', hint: 'Get it on', url: '' },
  { name: 'App Store', hint: 'Download on the', url: '' },
]
const POINTS = ['Buy units in minutes', 'Flexible minimum buy']
const EXAMPLE_UNITS = 1_000

function Phone() {
  return (
    <div className="phone" aria-hidden="true">
      <div className="phone-screen">
        <p>Units owned (example)<strong>{formatUnits(EXAMPLE_UNITS, false)}</strong></p>
        <div className="phone-row"><span>Your equity</span><b>{formatEquity(EXAMPLE_UNITS)}</b></div>
        <div className="phone-row"><span>Share certificate</span><Icon name="certificate" /></div>
        <div className="phone-row"><span>Payment confirmed</span><Icon name="check" /></div>
      </div>
    </div>
  )
}

export default function MobileApp() {
  return (
    <section className="section" id="app">
      <div className="app-panel">
        <div className="app-text">
          <h2>Your stake, in your pocket</h2>
          <p className="lead">Buy units, watch your equity grow and collect profit share, all from the TagMi app.</p>
          <ul className="app-points">{POINTS.map(point => <li key={point}><Icon name="check" />{point}</li>)}</ul>
          <div className="stores">
            {STORES.map(({ url, hint, name }) => {
              const content = <><small>{url ? hint : 'Coming soon'}</small>{name}</>
              return url ? <a key={name} href={url} className="store">{content}</a> : <span key={name} className="store">{content}</span>
            })}
          </div>
        </div>
        <Phone />
      </div>
    </section>
  )
}

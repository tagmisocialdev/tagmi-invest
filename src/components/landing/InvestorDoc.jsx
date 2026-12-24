import { useState } from 'react'
import {
  INVESTOR_UNITS, TOTAL_UNITS, formatEquity, formatMoney, formatUnits, priceAt, projectedCents,
} from '../../../shared/offering.js'
import Icon from '../Icon.jsx'

const usd = cents => formatMoney(cents, 'USD')
const PRICE = priceAt()

const TABS = {
  info: {
    label: 'Information',
    heading: 'The offer',
    rows: [
      ['Company Name', 'TagMi'],
      ['Total Company Units', formatUnits(TOTAL_UNITS, false), '(100% Equity)'],
      ['Shares Released for Sale', formatUnits(INVESTOR_UNITS), `(${formatEquity(INVESTOR_UNITS)} Equity)`],
      ['Price per Unit', usd(PRICE)],
      ['Total Raise Target', '$150,000'],
      ['Investor Benefits', 'Equity ownership, profit sharing under the company distribution policy, and a digital certificate of ownership'],
    ],
  },
  revenue: {
    label: 'Revenue Summary',
    heading: 'Projection per Unit',
    rows: [
      ['Price per Unit', usd(PRICE)],
      ['Projected Value per Unit', usd(projectedCents(PRICE)), '(over 3 months)'],
      ['Projected Change per Unit', usd(projectedCents(PRICE) - PRICE)],
      ['Guarantee', 'None. Projections may not be met and you could lose the money you invest.'],
    ],
  },
}

export default function InvestorDoc() {
  const [tab, setTab] = useState('info')
  const { heading, rows } = TABS[tab]

  return (
    <section className="section" id="investor-doc">
      <div className="doc-top">
        <h2>Investor Information Document</h2>
        <span className="verified-badge"><Icon name="check" />Verified terms, updated June 2026</span>
      </div>
      <div className="doc-card">
        <div className="doc-tabs" role="group" aria-label="Document section">
          {Object.entries(TABS).map(([key, { label }]) => (
            <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
        <h3>{heading}</h3>
        <dl>
          {rows.map(([key, value, note]) => (
            <div className="doc-row" key={key}><dt>{key}</dt><dd>{value}{note && <span> {note}</span>}</dd></div>
          ))}
        </dl>
      </div>
    </section>
  )
}

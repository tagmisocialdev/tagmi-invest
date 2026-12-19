import { useState } from 'react'
import {
  INVESTOR_UNITS, TOTAL_UNITS, formatEquity, formatMoney, formatUnits, priceAt, projectedCents,
} from '../../../shared/offering.js'
import SectionLabel from './SectionLabel.jsx'

const usd = cents => formatMoney(cents, 'USD')
const PRICE = priceAt()

const TABS = {
  info: {
    label: 'Information',
    heading: 'Investor Information Document',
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
    <section className="doc-section" id="investor-doc">
      <div className="doc-section-top">
        <div className="doc-section-left">
          <SectionLabel number="04">DOCUMENTATION</SectionLabel>
          <h2 className="doc-heading">Investor Information Document</h2>
        </div>
        <div className="verified-badge">
          <span className="verified-icon">✓</span>
          Verified terms
        </div>
      </div>

      <div className="doc-card">
        <div className="doc-card-header">
          <div className="doc-file-row">
            <div className="doc-file-icon">T</div>
            <div>
              <div className="doc-filename">TagMi Investor Document</div>
              <div className="doc-file-meta">2 sections · updated June 2026</div>
            </div>
          </div>
          <div className="doc-card-tabs" role="group" aria-label="Document section">
            {Object.entries(TABS).map(([key, { label }]) => (
              <button key={key} aria-pressed={tab === key} className={`doc-ctab${tab === key ? ' active' : ''}`} onClick={() => setTab(key)}>{label}</button>
            ))}
          </div>
        </div>

        <div className="doc-card-body">
          <h3 className="doc-inner-heading">{heading}</h3>
          <dl className="doc-data-rows">
            {rows.map(([key, value, note]) => (
              <div className="doc-data-row" key={key}>
                <dt className="doc-data-key">{key}</dt>
                <dd className="doc-data-val"><strong>{value}</strong>{note && <span className="doc-val-note"> {note}</span>}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}

import { INVESTOR_UNITS, TOTAL_UNITS, formatEquity, formatMoney, formatUnits, priceAt } from '../../../shared/offering.js'
import SectionLabel from './SectionLabel.jsx'

const STATS = [
  { icon: '◎', color: '#6d28d9', value: formatUnits(TOTAL_UNITS, false), label: 'Total company units = 100% equity' },
  { icon: '⊞', color: '#1c1c2e', value: formatUnits(INVESTOR_UNITS, false), highlight: formatEquity(INVESTOR_UNITS), label: 'Units released for investors' },
  { icon: '$', color: '#d97706', value: formatMoney(priceAt(), 'USD'), label: 'Price per unit. Buy as few as 1.' },
]

export default function Stats() {
  return (
    <section className="stats-section">
      <SectionLabel number="01">BUY UNITS</SectionLabel>
      <h2 className="stats-heading">Simple &amp; Transparent</h2>
      <div className="stats-grid">
        {STATS.map(stat => (
          <div key={stat.label} className="stat-card">
            <div className="stat-icon-box" style={{ background: stat.color }}>
              <span className="stat-icon-glyph" style={{ color: '#fff' }}>{stat.icon}</span>
            </div>
            <div className="stat-value">
              {stat.value}{stat.highlight && <> · <span className="stat-highlight">{stat.highlight}</span></>}
            </div>
            <div className="stat-label">{stat.label}</div>
          </div>
        ))}
      </div>
    </section>
  )
}

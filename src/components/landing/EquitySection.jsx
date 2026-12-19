import { useState } from 'react'
import { INVESTOR_UNITS, TOTAL_UNITS, equityPercent, formatUnits } from '../../../shared/offering.js'
import Calculator from '../Calculator.jsx'
import SectionLabel from './SectionLabel.jsx'

const ALLOC_TABS = [
  { label: 'Investors', units: INVESTOR_UNITS },
  { label: 'Founders & Team', units: TOTAL_UNITS - INVESTOR_UNITS },
  { label: 'Total', units: TOTAL_UNITS },
]

export default function EquitySection() {
  const [tabIdx, setTabIdx] = useState(0)

  const tab = ALLOC_TABS[tabIdx]
  const equity = equityPercent(tab.units)

  return (
    <section className="calc-section">
      <SectionLabel number="02">EQUITY STRUCTURE</SectionLabel>

      <div className="calc-layout">
        <div className="calc-left">
          <h2 className="calc-heading">See what you would own</h2>
          <p className="calc-desc">Work out your stake with the calculator, or see how the company is divided.</p>

          <div className="alloc-card">
            <div className="alloc-tabs">
              {ALLOC_TABS.map((t, i) => (
                <button
                  key={t.label}
                  aria-pressed={tabIdx === i}
                  className={`alloc-tab${tabIdx === i ? ' active' : ''}`}
                  onClick={() => setTabIdx(i)}
                >{t.label}</button>
              ))}
            </div>

            <div className="alloc-pct-row">
              <span className="alloc-pct-main">{equity}%</span>
              {equity < 100 && (
                <span className="alloc-pct-other">{100 - equity}%</span>
              )}
            </div>

            <div className="alloc-tbl-head">
              <span>CATEGORY</span>
              <span>UNITS</span>
              <span>% EQUITY</span>
            </div>
            <div className="alloc-tbl-row">
              <span>{tab.label}</span>
              <span>{formatUnits(tab.units, false)}</span>
              <span className="alloc-equity-val">{equity}%</span>
            </div>
          </div>
        </div>

        <div className="calc-right">
          <Calculator />
        </div>
      </div>
    </section>
  )
}

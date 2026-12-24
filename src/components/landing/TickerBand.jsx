const ITEMS = [
  'Co-banking',
  'Digital certificate of ownership',
  'On-chain',
  '15% revenue pool',
  'Invest early',
  'Equity ownership',
  'Profit sharing',
]

export default function TickerBand() {
  return (
    <div className="ticker-band" aria-hidden="true">
      <div className="ticker-track">
        {[...ITEMS, ...ITEMS, ...ITEMS].map((item, i) => <span key={i} className="ticker-item">{item}</span>)}
      </div>
    </div>
  )
}

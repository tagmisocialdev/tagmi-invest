const TICKER_ITEMS = [
  'CO-BANKING',
  'DIGITAL CERTIFICATE OF OWNERSHIP',
  'USDT BEP20',
  'ON-CHAIN',
  '15% REVENUE POOL',
  'INVEST EARLY',
  'EQUITY OWNERSHIP',
  'PROFIT SHARING',
]

export default function TickerBand() {
  const items = [...TICKER_ITEMS, ...TICKER_ITEMS, ...TICKER_ITEMS]
  return (
    <div className="ticker-band" aria-hidden="true">
      <div className="ticker-track">
        {items.map((item, i) => (
          <span key={i} className="ticker-item">
            <span className="ticker-sep">·</span>{item}
          </span>
        ))}
      </div>
    </div>
  )
}

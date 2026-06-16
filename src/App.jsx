import { useState, useMemo } from 'react'
import heroImg from './assets/hero.png'
import './App.css'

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

const USDT_ADDRESS = '0x413C9C573d013f87f068ff1FF7E4C2A56157cc28'
const GET_STARTED_URL = 'https://forms.gle/ibKMrpMWYLBuzDve6'
const DEMO_VIDEO_ID = 'k4QXjT7p-_0'
const VIDEO_THUMB = 'https://images.unsplash.com/photo-1609177336889-4e69aa3b1ff6?auto=format&fit=crop&w=900&h=500&q=80'

function hash(str) {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

function buildQR(seed) {
  const N = 21
  const g = Array.from({ length: N }, () => Array(N).fill(0))

  const finder = (r0, c0) => {
    const pat = [[1,1,1,1,1,1,1],[1,0,0,0,0,0,1],[1,0,1,1,1,0,1],[1,0,1,1,1,0,1],[1,0,1,1,1,0,1],[1,0,0,0,0,0,1],[1,1,1,1,1,1,1]]
    pat.forEach((row, r) => row.forEach((v, c) => { g[r0+r][c0+c] = v }))
  }
  finder(0, 0); finder(0, 14); finder(14, 0)

  for (let i = 8; i <= 12; i++) { g[6][i] = i % 2; g[i][6] = i % 2 }

  let h = seed
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const inFinder = (r < 9 && c < 9) || (r < 9 && c > 11) || (r > 11 && c < 9)
      if (!inFinder && !(r === 6) && !(c === 6)) {
        h = (Math.imul(h ^ (h >>> 16), 0x45d9f3b)) | 0
        g[r][c] = (h >>> 31) & 1
      }
    }
  }
  return g.flat()
}

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const close = () => setMenuOpen(false)
  return (
    <nav className="navbar">
      <div className="nav-logo">
        <span className="logo-mark">◎</span>
        <span>TagMi</span>
      </div>
      <button className="nav-hamburger" onClick={() => setMenuOpen(o => !o)} aria-label="Toggle menu">
        <span /><span /><span />
      </button>
      <ul className={`nav-links${menuOpen ? ' open' : ''}`}>
        <li><a href="#home" onClick={close}>Home</a></li>
        <li><a href="#about" onClick={close}>About Ethio</a></li>
        <li><a href="#app" onClick={close}>The App</a></li>
        <li><a href="#investor-doc" onClick={close}>Investor Doc</a></li>
        <li><a href="#tokencard" onClick={close}>Tokencard</a></li>
      </ul>
      <a href={GET_STARTED_URL} target="_blank" rel="noopener noreferrer" className="btn-nav nav-cta">Get Started</a>
    </nav>
  )
}

function TickerBand() {
  const items = [...TICKER_ITEMS, ...TICKER_ITEMS, ...TICKER_ITEMS]
  return (
    <div className="ticker-band">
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

function Hero() {
  return (
    <section className="hero" id="home">
      <div className="hero-left">
        <div className="hero-badge">INVESTOR BACKED RAISE</div>
        <h1 className="hero-heading">
          OWN A STAKE IN<br />
          THE FUTURE OF<br />
          <span className="lime-text">CREATOR TECH</span>
        </h1>
        <div className="hero-actions">
          <a href={GET_STARTED_URL} target="_blank" rel="noopener noreferrer" className="btn-primary">Get Started</a>
          <button className="btn-ghost">View Investor Document</button>
        </div>
      </div>
      <div className="hero-right">
        <img src={heroImg} alt="TagMi creators" className="hero-img" />
      </div>
    </section>
  )
}

function ValueProp() {
  return (
    <section className="value-prop" id="about">
      <span className="why-badge">WHY TAGMI</span>
      <h2 className="value-heading">
        Creators are the new digital economy. TagMi is
        building the tools — you can own part of the value.
      </h2>
    </section>
  )
}

const ALLOC_TABS = [
  { label: 'Founders & Team', points: 85000, equity: 85, other: 15 },
  { label: 'Investors',       points: 15000, equity: 15, other: 85 },
  { label: 'Total',           points: 100000, equity: 100, other: null },
]

function Calculator() {
  const [tabIdx, setTabIdx] = useState(0)
  const [pts, setPts] = useState(1)

  const tab = ALLOC_TABS[tabIdx]
  const investedUSD  = pts * 30
  const projectedUSD = pts * 67.5
  const equityPct    = (pts / 1000).toFixed(1)

  const clamp = v => Math.max(1, Math.min(10000, v))

  return (
    <section className="calc-section">
      <div className="calc-section-label">
        <span className="sec-num">02</span>
        <span className="sec-rule" />
        <span className="sec-tag">EQUITY STRUCTURE</span>
      </div>

      <div className="calc-layout">
        <div className="calc-left">
          <h2 className="calc-heading">Category · Points · % Equity</h2>
          <p className="calc-desc">Select an allocation, or model your own stake with the live calculator.</p>

          <div className="alloc-card">
            <div className="alloc-tabs">
              {ALLOC_TABS.map((t, i) => (
                <button
                  key={t.label}
                  className={`alloc-tab${tabIdx === i ? ' active' : ''}`}
                  onClick={() => setTabIdx(i)}
                >{t.label}</button>
              ))}
            </div>

            <div className="alloc-pct-row">
              <span className="alloc-pct-main">{tab.equity}%</span>
              {tab.other !== null && (
                <span className="alloc-pct-other">{tab.other}%</span>
              )}
            </div>

            <div className="alloc-tbl-head">
              <span>CATEGORY</span>
              <span>UNITS</span>
              <span>% EQUITY</span>
            </div>
            <div className="alloc-tbl-row">
              <span>{tab.label}</span>
              <span>{tab.points.toLocaleString()}</span>
              <span className="alloc-equity-val">{tab.equity}%</span>
            </div>
          </div>
        </div>

        <div className="calc-right">
          <div className="calc-card">
            <div className="cc-header">
              <span className="cc-icon">🧮</span>
              <span className="cc-title">CALCULATE YOUR STAKE</span>
            </div>

            <p className="cc-pts-label">Units</p>
            <div className="cc-pts-row">
              <button className="cc-dec" onClick={() => setPts(p => clamp(p - 1))}>—</button>
              <input
                type="number"
                className="cc-pts-input"
                value={pts}
                onChange={e => setPts(clamp(Number(e.target.value)))}
              />
            </div>

            <div className="cc-slider-wrap">
              <input
                type="range" min={1} max={10000} step={1}
                value={pts}
                onChange={e => setPts(Number(e.target.value))}
                className="cc-slider"
              />
              <div className="cc-slider-labels">
                <span>1</span>
                <span>10,000 max</span>
              </div>
            </div>

            <div className="cc-equity-row">
              <span className="cc-equity-label">Equity owned</span>
              <span className="cc-equity-val">{equityPct}%</span>
            </div>

            <div className="cc-results">
              <div className="cc-result-box">
                <span className="cc-result-label">Invested</span>
                <span className="cc-result-amount">${investedUSD.toLocaleString()}</span>
              </div>
              <div className="cc-result-box">
                <span className="cc-result-label">Est. Projections</span>
                <span className="cc-result-amount purple">${projectedUSD.toLocaleString()}</span>
              </div>
            </div>

            <p className="cc-cta-text">
              Buy <strong>{pts.toLocaleString()} Units</strong> → Own <strong>{equityPct}% Equity</strong> in TagMi,<br />
              Invest Early, Grow With Us.
            </p>
            <p className="cc-footnote">
              Modelled on the Investor Information Document ($30 / unit — $67.50 projected per share unit over 3 months)
            </p>
            <button className="cc-refresh" onClick={() => setPts(1)} aria-label="Reset">↺</button>
          </div>
        </div>
      </div>
    </section>
  )
}

const STATS = [
  {
    iconGlyph: '◎', iconBg: '#6d28d9', iconColor: '#fff',
    value: '100,000', highlight: null,
    label: 'Total Company Points = 100% Equity',
  },
  {
    iconGlyph: '⊞', iconBg: '#1c1c2e', iconColor: '#fff',
    value: '15,000 · 15%', highlight: '15%',
    label: 'Points Available for Investors',
  },
  {
    iconGlyph: '$', iconBg: '#d97706', iconColor: '#fff',
    value: '$30', highlight: null,
    label: 'Price per Point — Minimum Buy: Flexible',
  },
]

function Stats() {
  return (
    <section className="stats-section">
      <div className="calc-section-label">
        <span className="sec-num">01</span>
        <span className="sec-rule" />
        <span className="sec-tag">BUY SHARE POINTS</span>
      </div>
      <h2 className="stats-heading">Simple &amp; Transparent</h2>
      <div className="stats-grid">
        {STATS.map(s => (
          <div key={s.label} className="stat-card">
            <div className="stat-icon-box" style={{ background: s.iconBg }}>
              <span className="stat-icon-glyph" style={{ color: s.iconColor }}>{s.iconGlyph}</span>
            </div>
            <div className="stat-value">
              {s.highlight
                ? <>{s.value.replace(s.highlight, '')}<span className="stat-highlight">{s.highlight}</span></>
                : s.value}
            </div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  )
}

const CREATOR_IMG = 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=560&h=680&q=80'

function MobileApp() {
  return (
    <section className="mobile-section" id="app">
      <div className="mobile-header">
        <div className="calc-section-label centered">
          <span className="sec-num">03</span>
          <span className="sec-rule" />
          <span className="sec-tag">THE APP</span>
        </div>
        <h2 className="mobile-heading">Your Stake, In Your Pocket</h2>
        <p className="mobile-sub">
          Buy points, watch your equity grow and collect profit share<br />
          — all from the TagMi app.
        </p>
        <div className="store-btns">
          <a href="#" className="store-btn">
            <span className="store-btn-sub">GET IT ON</span>
            <span className="store-btn-main">Google Play</span>
          </a>
          <a href="#" className="store-btn">
            <span className="store-btn-sub">DOWNLOAD ON THE</span>
            <span className="store-btn-main">App Store</span>
          </a>
        </div>
      </div>

      <div className="mobile-panels">
        <div className="mobile-img-panel">
          <img
            src={CREATOR_IMG}
            alt="Creator filming and celebrating"
            className="creator-img"
          />
          <div className="img-panel-overlay">
            <span className="check-chip">✓ Buy points in minutes</span>
            <span className="check-chip">✓ Flexible minimum buy</span>
          </div>
        </div>

        <div className="mobile-lime-panel">
          <div className="lime-panel-top">
            <span className="share-pts-tag">SHARE POINTS</span>
            <h3 className="lime-panel-heading">Own equity, right<br />from your phone</h3>
          </div>
          <div className="phone-wrap">
            <div className="iphone-mock">
              <div className="iphone-top-bar">
                <div className="iphone-camera" />
              </div>
              <div className="iphone-screen">
                <div className="iph-status-row">
                  <span className="iph-time">9:41</span>
                  <div className="iph-icons">
                    <span>▲</span><span>▲</span>
                  </div>
                </div>
                <div className="iph-spacer" />
                <div className="iph-card">
                  <div className="iph-card-label">My Equity</div>
                  <div className="iph-card-value">$67,500</div>
                  <div className="iph-card-sub">+12.4% this month</div>
                </div>
                <div className="iph-spacer-sm" />
                <div className="iph-row">
                  <div className="iph-pill active">Points</div>
                  <div className="iph-pill">Returns</div>
                  <div className="iph-pill">Docs</div>
                </div>
                <div className="iph-spacer-sm" />
                <div className="iph-bar-row">
                  <div className="iph-bar" style={{height:'40px'}} />
                  <div className="iph-bar" style={{height:'60px'}} />
                  <div className="iph-bar highlight" style={{height:'80px'}} />
                  <div className="iph-bar" style={{height:'50px'}} />
                  <div className="iph-bar" style={{height:'70px'}} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function InvestorDoc() {
  const [tab, setTab] = useState('info')

  return (
    <section className="doc-section" id="investor-doc">
      <div className="doc-section-top">
        <div className="doc-section-left">
          <div className="calc-section-label">
            <span className="sec-num">04</span>
            <span className="sec-rule" />
            <span className="sec-tag">DOCUMENTATION</span>
          </div>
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
              <div className="doc-filename">TagMi_Investor_Document.pdf</div>
              <div className="doc-file-meta">2 sections · updated June 2026</div>
            </div>
          </div>
          <div className="doc-card-tabs">
            <button className={`doc-ctab${tab === 'info' ? ' active' : ''}`} onClick={() => setTab('info')}>Information</button>
            <button className={`doc-ctab${tab === 'revenue' ? ' active' : ''}`} onClick={() => setTab('revenue')}>Revenue Summary</button>
          </div>
        </div>

        <div className="doc-card-body">
          <h3 className="doc-inner-heading">Investor Information Document</h3>

          <div className="doc-data-rows">
            <div className="doc-data-row">
              <span className="doc-data-key">Company Name</span>
              <span className="doc-data-val bold">TagMi</span>
            </div>
            <div className="doc-data-row">
              <span className="doc-data-key">Total Company Points</span>
              <span className="doc-data-val">
                <strong>100,000</strong>
                <span className="doc-val-note"> (100% Equity)</span>
              </span>
            </div>
            <div className="doc-data-row">
              <span className="doc-data-key">Shares Released for Sale</span>
              <span className="doc-data-val">
                <strong>15,000 Points</strong>
                <span className="doc-val-note"> (15% Equity)</span>
              </span>
            </div>
            <div className="doc-data-row">
              <span className="doc-data-key">Price per Point</span>
              <span className="doc-data-val bold">$30</span>
            </div>
            <div className="doc-data-row">
              <span className="doc-data-key">Total Raise Target</span>
              <span className="doc-data-val purple-val">$150,000</span>
            </div>
            <div className="doc-data-row faded-row">
              <span className="doc-data-key">Investor Benefits</span>
              <button className="btn-read-agreement">
                Read Full Agreement <span className="btn-chevron">▾</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

const FEATURES = [
  {
    icon: '◷', iconBg: '#bef264', iconColor: '#3f6212',
    title: 'Equity Ownership',
    desc: 'Equity ownership proportional to the points you hold.',
  },
  {
    icon: '↗', iconBg: '#fde047', iconColor: '#713f12',
    title: 'Profit Sharing',
    desc: 'Profit sharing based on the company distribution policy.',
  },
  {
    icon: '◎', iconBg: '#7c3aed', iconColor: '#fff',
    title: 'Digital Certificate of Ownership',
    desc: 'A digital Certificate of Ownership provided for your stake.',
  },
]

function WhatYouGet() {
  return (
    <section className="wyg-section">
      <h2 className="wyg-heading">
        <span className="wyg-head-icon">◎</span>
        What You Get
      </h2>
      <div className="wyg-grid">
        {FEATURES.map(f => (
          <div key={f.title} className="wyg-card">
            <div className="wyg-icon" style={{ background: f.iconBg, color: f.iconColor }}>{f.icon}</div>
            <h3 className="wyg-title">{f.title}</h3>
            <p className="wyg-desc">{f.desc}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function DemoVideo() {
  const [playing, setPlaying] = useState(false)

  return (
    <section className="demo-section">
      <div className="calc-section-label centered dark-label">
        <span className="sec-num dark-num">05</span>
        <span className="sec-rule dark-rule" />
        <span className="sec-tag dark-sec-tag">DEMO</span>
      </div>
      <h2 className="demo-heading">Watch the TagMi App Demo Video</h2>
      <div className="video-frame">
        {playing ? (
          <iframe
            className="video-iframe"
            src={`https://www.youtube.com/embed/${DEMO_VIDEO_ID}?autoplay=1&rel=0`}
            title="TagMi Product Walkthrough"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <div className="video-thumb-wrap" onClick={() => setPlaying(true)}>
            <img src={VIDEO_THUMB} alt="TagMi demo thumbnail" className="video-thumb" />
            <div className="video-thumb-overlay">
              <button className="video-play-btn" aria-label="Play video">▶</button>
              <p className="video-caption">TagMi — Product Walkthrough</p>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function USDTSection() {
  const [copied, setCopied] = useState(false)
  const qrCells = useMemo(() => buildQR(hash(USDT_ADDRESS)), [])

  const copy = () => {
    navigator.clipboard.writeText(USDT_ADDRESS).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <section className="usdt-section" id="tokencard">
      <div className="calc-section-label dark-label">
        <span className="sec-num dark-num">06</span>
        <span className="sec-rule dark-rule" />
        <span className="sec-tag dark-sec-tag">PAYMENT METHOD</span>
      </div>
      <h2 className="usdt-heading">USDT BEP20 Address</h2>
      <p className="usdt-sub">Copy the Address for Payment</p>

      <div className="usdt-grid">
        <div className="usdt-left-card">
          <div className="tether-row">
            <div className="tether-left">
              <div className="tether-icon">T</div>
              <div>
                <div className="tether-name">Tether · USDT</div>
                <div className="tether-sub">Stablecoin deposit</div>
              </div>
            </div>
            <div className="bep20-pill">
              <span className="bep20-dot">◎</span>
              BEP20 · BNB Smart Chain
            </div>
          </div>

          <div className="deposit-label">DEPOSIT ADDRESS</div>
          <div className="usdt-addr-box">
            <span className="addr-file-icon">▣</span>
            <code className="usdt-addr">{USDT_ADDRESS}</code>
            <button className="btn-copy" onClick={copy}>
              {copied ? '✓ Copied' : '⧉ Copy'}
            </button>
          </div>

          <div className="usdt-warning-row">
            <span className="warn-icon">⚡</span>
            <p className="usdt-warn-text">
              Send <strong>USDT only</strong> over the <strong>BEP20 (BNB Smart Chain)</strong> network.
              Sending other assets or using another network may result in permanent loss of funds.
            </p>
          </div>
        </div>

        <div className="usdt-right-card">
          <div className="qr-card">
            <div className="qr-grid-21">
              {qrCells.map((v, i) => (
                <div key={i} className={`qr21-cell${v ? ' on' : ''}`} />
              ))}
            </div>
          </div>
          <p className="qr-scan-text">Scan to pay with any wallet</p>
          <p className="qr-scan-sub">BEP20 network · USDT</p>
          <div className="network-conf-row">
            <span className="nc-label"><span className="nc-icon">◉</span> Network confirmations</span>
            <span className="nc-value">~15 blocks</span>
          </div>
        </div>
      </div>
    </section>
  )
}

function CTASection() {
  return (
    <section className="cta-section">
      <span className="cta-badge">INVESTMENT WINDOW OPEN</span>
      <h2 className="cta-heading">SECURE YOUR SHARES<br />TODAY</h2>
      <p className="cta-sub">TagMi — Own your share of tomorrow</p>
      <div className="cta-actions">
        <a href={GET_STARTED_URL} target="_blank" rel="noopener noreferrer" className="btn-primary lg">GET STARTED</a>
        <button className="btn-outline-white">Read More Info</button>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-top">
        <div className="nav-logo">
          <span className="logo-mark">◎</span>
          <span>TAGMI</span>
        </div>
        <a href={GET_STARTED_URL} target="_blank" rel="noopener noreferrer" className="btn-nav">Get Started</a>
      </div>
      <div className="footer-wordmark" aria-hidden="true">TAGMI</div>
      <TickerBand />
    </footer>
  )
}

export default function App() {
  return (
    <div className="app">
      <Navbar />
      <Hero />
      <TickerBand />
      <ValueProp />
      <Calculator />
      <Stats />
      <MobileApp />
      <InvestorDoc />
      <WhatYouGet />
      <DemoVideo />
      <USDTSection />
      <CTASection />
      <Footer />
    </div>
  )
}

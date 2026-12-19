import SectionLabel from './SectionLabel.jsx'

const CREATOR_IMG = 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=560&h=680&q=80'

// Fill in each url once the app is listed; until then the button reads "Coming soon".
const STORES = [
  { name: 'Google Play', hint: 'Get it on', url: '' },
  { name: 'App Store', hint: 'Download on the', url: '' },
]

export default function MobileApp() {
  return (
    <section className="mobile-section" id="app">
      <div className="mobile-header">
        <SectionLabel number="03" centered>THE APP</SectionLabel>
        <h2 className="mobile-heading">Your Stake, In Your Pocket</h2>
        <p className="mobile-sub">
          Buy units, watch your equity grow and collect profit share<br />
          — all from the TagMi app.
        </p>
        <div className="store-btns">
          {STORES.map(({ url, hint, name }) => {
            const content = <><span className="store-btn-sub">{url ? hint : 'Coming soon'}</span><span className="store-btn-main">{name}</span></>
            return url
              ? <a key={name} href={url} className="store-btn">{content}</a>
              : <span key={name} className="store-btn soon">{content}</span>
          })}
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
            <span className="check-chip">✓ Buy units in minutes</span>
            <span className="check-chip">✓ Flexible minimum buy</span>
          </div>
        </div>

        <div className="mobile-lime-panel">
          <div className="lime-panel-top">
            <span className="share-pts-tag">YOUR UNITS</span>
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
                  <div className="iph-pill active">Units</div>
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

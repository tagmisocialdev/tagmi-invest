import { Link } from 'react-router-dom'

export default function CallToAction() {
  return (
    <section className="cta-section">
      <span className="cta-badge">INVESTMENT WINDOW OPEN</span>
      <h2 className="cta-heading">SECURE YOUR SHARES<br />TODAY</h2>
      <p className="cta-sub">TagMi — Own your share of tomorrow</p>
      <div className="cta-actions">
        <Link to="/invest" className="btn-primary lg">Buy units</Link>
        <a href="#calculator" className="btn-ghost lg">Calculate your stake</a>
      </div>
    </section>
  )
}

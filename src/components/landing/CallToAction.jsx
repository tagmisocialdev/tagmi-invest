import { Link } from 'react-router-dom'

export default function CallToAction() {
  return (
    <section className="section cta-section">
      <h2>Secure your shares today</h2>
      <p className="lead">Own your share of tomorrow with TagMi.</p>
      <div className="cta-actions">
        <Link to="/invest" className="btn-primary lg">Buy units</Link>
        <a href="#calculator" className="btn-ghost lg">Calculate your stake</a>
      </div>
    </section>
  )
}

import { Link } from 'react-router-dom'
import TickerBand from './TickerBand.jsx'

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-top">
        <div className="nav-logo"><span className="logo-mark">◎</span><span>TAGMI</span></div>
        <Link to="/invest" className="btn-nav">Buy units</Link>
      </div>
      <div className="footer-wordmark" aria-hidden="true">TAGMI</div>
      <TickerBand />
    </footer>
  )
}

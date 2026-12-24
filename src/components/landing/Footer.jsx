import { Link } from 'react-router-dom'
import Logo from '../Logo.jsx'
import TickerBand from './TickerBand.jsx'

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-top">
        <div className="nav-logo"><Logo /></div>
        <Link to="/invest" className="btn-nav">Buy units</Link>
      </div>
      <div className="footer-wordmark" aria-hidden="true">TAGMI</div>
      <TickerBand />
    </footer>
  )
}

import { Link } from 'react-router-dom'
import { COMPANY_NAME } from '../../../shared/offering.js'
import { InvestorDocLink } from '../InvestorDocument.jsx'
import Logo from '../Logo.jsx'

export default function Footer() {
  return (
    <footer className="section footer">
      <a href="#home" className="nav-logo"><Logo /></a>
      <ul>
        <li><Link to="/invest">Buy units</Link></li>
        <li><Link to="/dashboard">Dashboard</Link></li>
        <li><a href="#calculator">Calculator</a></li>
        <li><InvestorDocLink className="link-button">Investor document</InvestorDocLink></li>
      </ul>
      <p>{COMPANY_NAME}. Projections are not guaranteed, and you could lose the money you invest.</p>
    </footer>
  )
}

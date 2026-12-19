import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../lib/hooks.js'

const LINKS = [
  ['#about', 'Why TagMi'],
  ['#calculator', 'Calculator'],
  ['#app', 'The App'],
  ['#investor-doc', 'Investor Doc'],
  ['#usdt', 'Pay with USDT'],
]

function AccountLink(props) {
  const { user } = useAuth()
  return <Link to={user ? '/dashboard' : '/login'} {...props}>{user ? 'Dashboard' : 'Log in'}</Link>
}

export default function Navbar() {
  const { referralsOpen } = useAuth()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <nav className="navbar" aria-label="Main">
      <a href="#home" className="nav-logo" onClick={close}><span className="logo-mark">◎</span><span>TagMi</span></a>
      <ul id="nav-links" className={`nav-links${open ? ' open' : ''}`}>
        {LINKS.map(([href, label]) => <li key={href}><a href={href} onClick={close}>{label}</a></li>)}
        {referralsOpen && <li><Link to="/referrals" onClick={close}>Referrals</Link></li>}
        <li className="nav-account"><AccountLink onClick={close} /></li>
      </ul>
      <div className="nav-actions">
        <AccountLink className="nav-login" />
        <Link to="/invest" className="btn-primary nav-buy">Buy units</Link>
        <button className="nav-hamburger" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open} aria-controls="nav-links">
          <span /><span /><span />
        </button>
      </div>
    </nav>
  )
}

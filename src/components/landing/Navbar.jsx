import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../lib/hooks.js'
import Icon from '../Icon.jsx'
import { InvestorDocLink } from '../InvestorDocument.jsx'
import Logo from '../Logo.jsx'

const LINKS = [
  ['#about', 'Why TagMi'],
  ['#calculator', 'Calculator'],
  ['#app', 'The App'],
]

function AccountLink({ children, ...props }) {
  const { user } = useAuth()
  return <Link to={user ? '/dashboard' : '/login'} {...props}>{user ? 'Dashboard' : 'Log in'}{children}</Link>
}

export default function Navbar() {
  const { referralsOpen } = useAuth()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  useEffect(() => {
    if (!open) return
    const onKeyDown = event => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <nav className="navbar" aria-label="Main">
      <a href="#home" className="nav-logo" onClick={close}><Logo /></a>
      <ul id="nav-links" className={`nav-links${open ? ' open' : ''}`}>
        {LINKS.map(([href, label]) => <li key={href}><a href={href} onClick={close}>{label}<Icon name="arrow" /></a></li>)}
        <li><InvestorDocLink onClick={close}>Investor Doc<Icon name="arrow" /></InvestorDocLink></li>
        {referralsOpen && <li><Link to="/referrals" onClick={close}>Referrals<Icon name="arrow" /></Link></li>}
        <li className="nav-account"><AccountLink onClick={close}><Icon name="arrow" /></AccountLink></li>
      </ul>
      <div className="nav-actions">
        <AccountLink className="nav-login" />
        <Link to="/invest" className="btn-primary">Buy units</Link>
        <button className="nav-menu-button" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open} aria-controls="nav-links">
          <Icon name={open ? 'close' : 'menu'} />
        </button>
      </div>
    </nav>
  )
}

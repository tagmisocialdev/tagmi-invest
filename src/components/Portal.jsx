import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAction, useAuth } from '../lib/hooks.js'
import Icon from './Icon.jsx'
import Logo from './Logo.jsx'

export function Notice({ tone = 'error', children }) {
  return <div className={`p-notice ${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>
}

export function PortalLayout() {
  const { user, logout, referralsOpen } = useAuth()
  const signOut = useAction(logout)
  return (
    <div className="portal">
      <header className="p-header">
        <Link to="/" className="nav-logo"><Logo /></Link>
        {user ? (
          <>
            <nav className="p-nav" aria-label="Investor">
              <NavLink to="/dashboard"><Icon name="home" />Dashboard</NavLink>
              <NavLink to="/invest"><Icon name="add" />Buy units</NavLink>
              {referralsOpen && <NavLink to="/referrals"><Icon name="share" />Referrals</NavLink>}
              <NavLink to="/security"><Icon name="lock" />Security</NavLink>
            </nav>
            {user.admin && <Link to="/admin" className="p-back">Admin</Link>}
            <button className="p-logout" onClick={signOut.run} disabled={signOut.busy}>Log out</button>
          </>
        ) : <Link to="/" className="p-back">Back to site</Link>}
      </header>
      <main className="p-main">
        {signOut.error && <Notice>{signOut.error.message}</Notice>}
        <Outlet />
      </main>
    </div>
  )
}

export function RequireUser() {
  const { user, loading, error, refresh } = useAuth()
  const location = useLocation()
  if (loading) return <p className="p-muted">Loading…</p>
  if (error) {
    return (
      <div className="p-narrow">
        <Notice>{error.message}</Notice>
        <button className="btn-ghost" onClick={refresh}>Try again</button>
      </div>
    )
  }
  if (!user) {
    // Someone about to buy is most likely new; anyone else is coming back.
    const to = location.pathname === '/invest' ? '/register' : '/login'
    return <Navigate to={to} replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}

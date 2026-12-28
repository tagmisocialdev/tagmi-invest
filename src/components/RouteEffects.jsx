import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const TITLES = {
  '/': 'TagMi — Own a Stake in the Future of Creator Tech',
  '/login': 'Log in · TagMi',
  '/register': 'Create account · TagMi',
  '/forgot-password': 'Reset password · TagMi',
  '/reset-password': 'Choose a new password · TagMi',
  '/dashboard': 'Dashboard · TagMi',
  '/invest': 'Buy units · TagMi',
  '/referrals': 'Referrals · TagMi',
  '/admin': 'Withdrawals · TagMi admin',
  '/admin/equity': 'Equity · TagMi admin',
  '/security': 'Security · TagMi',
  '/payment/callback': 'Your payment · TagMi',
}

/** Page titles, and scrolling to the right place after a client-side navigation. */
export default function RouteEffects() {
  const { pathname, hash } = useLocation()
  const navigationType = useNavigationType()

  useEffect(() => { document.title = TITLES[pathname] ?? TITLES['/'] }, [pathname])
  const shownPath = useRef(null)
  useEffect(() => {
    // Links within a page are left to the browser, which scrolls them smoothly.
    if (shownPath.current === pathname) return
    shownPath.current = pathname
    const target = hash && document.getElementById(hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'instant' })
    else if (navigationType !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash, navigationType])
  return null
}

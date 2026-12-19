import { Link } from 'react-router-dom'
import { REFERRAL_PERCENT } from '../../../shared/offering.js'
import { useAuth } from '../../lib/hooks.js'

export default function ReferralSection() {
  const { referralsOpen } = useAuth()
  if (!referralsOpen) return null
  return (
    <section className="referral-section" id="referrals">
      <div>
        <h2>Invite. Build. Grow together.</h2>
        <p>Earn {REFERRAL_PERCENT}% of qualifying purchases made by your direct referrals.</p>
      </div>
      <Link to="/referrals" className="btn-primary lg">See how referrals work</Link>
    </section>
  )
}

import { Link } from 'react-router-dom'
import { REFERRAL_PERCENTS } from '../../../shared/offering.js'
import { useAuth } from '../../lib/hooks.js'

export default function ReferralSection() {
  const { referralsOpen } = useAuth()
  if (!referralsOpen) return null
  return (
    <section className="section referral-section" id="referrals">
      <div>
        <h2>Invite. Build. Grow together.</h2>
        <p className="lead">Earn {REFERRAL_PERCENTS.map(percent => `${percent}%`).join(', ')} on qualifying purchases across {REFERRAL_PERCENTS.length} levels of referrals.</p>
      </div>
      <Link to="/referrals" className="btn-primary lg">See how referrals work</Link>
    </section>
  )
}

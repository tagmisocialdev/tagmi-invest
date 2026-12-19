import { Link, Navigate } from 'react-router-dom'
import { REFERRAL_PERCENT, commissionMinor, formatMoney } from '../../shared/offering.js'
import { Notice } from '../components/Portal.jsx'
import { formatDate } from '../lib/date.js'
import { useApi, useAuth, useCopy } from '../lib/hooks.js'

const EXAMPLES = [['NGN', 5_000], ['NGN', 50_000], ['NGN', 100_000], ['USD', 5], ['USD', 100]]
const RULES = [
  'Direct referrals only.',
  'No second-level commissions.',
  'Commissions apply only to verified, completed and eligible purchases.',
  'Refunds, cancelled or reversed purchases do not qualify.',
  'All commissions are subject to the applicable securities regulations and legal approval before implementation.',
]
const STATUS = { due: ['pending', '◷', 'Due'], paid: ['paid', '✓', 'Paid out'], void: ['void', '–', 'Cancelled'] }

const listTotals = totals => Object.entries(totals).map(([currency, minor]) => formatMoney(minor, currency)).join(' + ') || formatMoney(0, 'USD')

function Earnings() {
  const { data, error, reload } = useApi('/referrals')
  const { copied, copy } = useCopy()
  if (!data) {
    if (!error) return <p className="p-muted">Loading…</p>
    return <div><Notice>{error.message}</Notice><button className="btn-ghost" onClick={reload}>Try again</button></div>
  }
  const { code, link, invited, totals, commissions } = data
  return (
    <>
      <section className="p-card">
        <h2>Your referral link</h2>
        <div className="p-share">
          <input aria-label="Your referral link" value={link} readOnly onFocus={event => event.target.select()} />
          <button className="btn-primary" onClick={() => copy(link)} aria-live="polite">{copied ? 'Copied' : 'Copy link'}</button>
        </div>
        <p className="p-muted small">Or share your code: <strong>{code}</strong>. It counts when someone new signs up with it.</p>
      </section>
      <dl className="p-tiles three">
        <div className="p-card"><dt>Direct referrals</dt><dd>{invited.toLocaleString('en-US')}</dd></div>
        <div className="p-card"><dt>Commission due</dt><dd>{listTotals(totals.due)}</dd></div>
        <div className="p-card"><dt>Paid out</dt><dd>{listTotals(totals.paid)}</dd></div>
      </dl>
      <section>
        <h2>Your commissions</h2>
        {!commissions.length && <p className="p-muted">None yet. A commission appears here when someone you invited completes a purchase.</p>}
        {commissions.length > 0 && (
          <div className="p-card p-table-card">
            <table className="p-table">
              <thead><tr><th>Date</th><th className="num">Purchase</th><th className="num">Commission</th><th>Status</th></tr></thead>
              <tbody>
                {commissions.map(({ currency, purchaseMinor, amountMinor, status, createdAt }, index) => {
                  const [tone, icon, label] = STATUS[status]
                  return (
                    <tr key={index}>
                      <td data-label="Date">{formatDate(createdAt)}</td>
                      <td data-label="Purchase" className="num">{formatMoney(purchaseMinor, currency)}</td>
                      <td data-label="Commission" className="num">{formatMoney(amountMinor, currency)}</td>
                      <td data-label="Status"><span className={`p-status ${tone}`}><span aria-hidden="true">{icon}</span> {label}</span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

function Join() {
  const state = { from: '/referrals' }
  return (
    <section className="p-card p-welcome">
      <h2>Get your referral link</h2>
      <p className="p-muted">Every TagMi account comes with one.</p>
      <div className="p-unfinished-actions">
        <Link to="/register" state={state} className="btn-primary">Create an account</Link>
        <Link to="/login" state={state} className="btn-ghost">Log in</Link>
      </div>
    </section>
  )
}

export default function Referrals() {
  const { user, loading, referralsOpen } = useAuth()
  if (loading) return <p className="p-muted">Loading…</p>
  if (!referralsOpen) return <Navigate to="/" replace />
  return (
    <>
      <h1>Invite. Build. Grow together.</h1>
      <p className="p-muted">Earn {REFERRAL_PERCENT}% of qualifying purchases made by your direct referrals.</p>
      {user ? <Earnings /> : <Join />}
      <div className="p-terms">
        <section>
          <h2>Commission examples</h2>
          <div className="p-card p-table-card">
            <table className="p-table p-examples">
              <thead><tr><th>Purchase</th><th className="num">Your commission</th></tr></thead>
              <tbody>
                {EXAMPLES.map(([currency, amount]) => (
                  <tr key={currency + amount}>
                    <td>{formatMoney(amount * 100, currency)}</td>
                    <td className="num">{formatMoney(commissionMinor(amount * 100), currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <h2>Programme rules</h2>
          <ul className="p-card p-rules">{RULES.map(rule => <li key={rule}>{rule}</li>)}</ul>
          <p className="p-muted small">TAGMI SOCIAL LIMITED</p>
        </section>
      </div>
    </>
  )
}

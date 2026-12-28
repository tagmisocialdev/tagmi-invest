import { Link, Navigate } from 'react-router-dom'
import { COMPANY_NAME, REFERRAL_PERCENTS, commissionMinor, formatMoney } from '../../shared/offering.js'
import { ChooseUsername, UseEarnings, Withdrawals } from '../components/Earnings.jsx'
import { Notice } from '../components/Portal.jsx'
import { formatDate } from '../lib/date.js'
import { useApi, useAuth, useCopy } from '../lib/hooks.js'

const EXAMPLES = [['NGN', 5_000], ['NGN', 50_000], ['NGN', 100_000], ['USD', 5], ['USD', 100]]
const RULES = [
  'You get your referral link after your first purchase of TagMi units.',
  `Commissions go ${REFERRAL_PERCENTS.length} levels deep and stop there.`,
  'Commissions apply only to verified, completed and eligible purchases.',
  'Refunds, cancelled or reversed purchases do not qualify.',
  'Earnings can buy TagMi units or be withdrawn to a bank account. Units bought with earnings do not earn anyone a commission.',
  'All commissions are subject to the applicable securities regulations and legal approval before implementation.',
]
const STATUS = { due: ['paid', '✓', 'Added to balance'], paid: ['paid', '✓', 'Paid out'], void: ['void', '–', 'Cancelled'] }

const LEVELS = [
  'Someone who signs up with your link',
  'Someone your level 1 referrals invite',
  'Someone your level 2 referrals invite',
]

const listTotals = totals => Object.entries(totals).filter(([, minor]) => minor !== 0).map(([currency, minor]) => formatMoney(minor, currency)).join(' + ') || formatMoney(0, 'USD')

/** Opens the phone's own share sheet. Closing it without sharing is reported as an error, which is fine to ignore. */
const shareLink = url => navigator.share({ title: 'TagMi', text: 'Join me on TagMi', url }).catch(() => {})

function Earnings() {
  const { data, error, reload } = useApi('/referrals')
  const { copied, copy } = useCopy()
  if (!data) {
    if (!error) return <p className="p-muted">Loading…</p>
    return <div><Notice>{error.message}</Notice><button className="btn-ghost" onClick={reload}>Try again</button></div>
  }
  const { username, code, link, invited, balances, paidOut, commissions, withdrawals } = data
  return (
    <>
      {!code && (
        <section className="p-card p-welcome">
          <h2>Buy units to get your referral link</h2>
          <p className="p-muted">Your link appears here as soon as your first purchase is confirmed.</p>
          <Link to="/invest" className="btn-primary lg">Buy units</Link>
        </section>
      )}
      {code && <section className="p-card">
        <h2>Your referral link</h2>
        <div className="p-share">
          <input aria-label="Your referral link" value={link} readOnly onFocus={event => event.target.select()} />
          <button className="btn-primary" onClick={() => copy(link)} aria-live="polite">{copied ? 'Copied' : 'Copy link'}</button>
          {navigator.share && <button className="btn-ghost" onClick={() => shareLink(link)}>Share</button>}
        </div>
        <p className="p-muted small">Or share your code: <strong>{code}</strong>. It counts when someone new signs up with it.</p>
        {!username && <ChooseUsername onDone={reload} />}
      </section>}
      <dl className="p-tiles">
        <div className="p-card">
          <dt>People referred</dt>
          <dd>{invited.reduce((sum, n) => sum + n, 0).toLocaleString('en-US')}</dd>
          <dd className="p-tile-note">{invited.map((n, index) => `Level ${index + 1}: ${n.toLocaleString('en-US')}`).join(' · ')}</dd>
        </div>
        <div className="p-card"><dt>Available earnings</dt><dd>{listTotals(balances)}</dd></div>
        <div className="p-card"><dt>Paid out</dt><dd>{listTotals(paidOut)}</dd></div>
      </dl>
      <UseEarnings balances={balances} withdrawals={withdrawals} reload={reload} />
      <Withdrawals withdrawals={withdrawals} />
      <section>
        <h2>Your commissions</h2>
        {!commissions.length && <p className="p-muted">None yet. A commission appears here when someone in your {REFERRAL_PERCENTS.length} levels completes a purchase.</p>}
        {commissions.length > 0 && (
          <div className="p-card p-table-card">
            <table className="p-table p-labelled">
              <thead><tr><th>Date</th><th>Level</th><th className="num">Purchase</th><th className="num">Commission</th><th>Status</th></tr></thead>
              <tbody>
                {commissions.map(({ level, currency, purchaseMinor, amountMinor, status, createdAt }, index) => {
                  const [tone, icon, label] = STATUS[status]
                  return (
                    <tr key={index}>
                      <td data-label="Date">{formatDate(createdAt)}</td>
                      <td data-label="Level">{level}</td>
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
      <p className="p-muted">Create an account and buy your first units. Your link is ready as soon as the purchase is confirmed.</p>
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
      <p className="p-muted">Earn on qualifying purchases across {REFERRAL_PERCENTS.length} levels of referrals.</p>
      <ol className="p-card p-levels">
        {REFERRAL_PERCENTS.map((percent, index) => (
          <li key={index}>
            <strong>{percent}%</strong>
            <span>Level {index + 1}</span>
            <span>{LEVELS[index]}</span>
          </li>
        ))}
      </ol>
      {user ? <Earnings /> : <Join />}
      <div className="p-terms">
        <section>
          <h2>Commission examples</h2>
          <div className="p-card p-table-card">
            <table className="p-table p-examples">
              <thead><tr><th>Purchase</th>{REFERRAL_PERCENTS.map((_, index) => <th key={index} className="num">Level {index + 1}</th>)}</tr></thead>
              <tbody>
                {EXAMPLES.map(([currency, amount]) => (
                  <tr key={currency + amount}>
                    <td>{formatMoney(amount * 100, currency)}</td>
                    {REFERRAL_PERCENTS.map((_, index) => (
                      <td key={index} className="num">{formatMoney(commissionMinor(amount * 100, index + 1), currency)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <h2>Programme rules</h2>
          <ul className="p-card p-rules">{RULES.map(rule => <li key={rule}>{rule}</li>)}</ul>
          <p className="p-muted small">{COMPANY_NAME}</p>
        </section>
      </div>
    </>
  )
}

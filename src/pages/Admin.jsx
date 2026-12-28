import { useState } from 'react'
import { Link, Navigate, NavLink } from 'react-router-dom'
import { formatMoney } from '../../shared/offering.js'
import AdminEquity from '../components/AdminEquity.jsx'
import { Notice } from '../components/Portal.jsx'
import { api } from '../lib/api.js'
import { formatDate } from '../lib/date.js'
import { useAction, useApi, useAuth, useCopy } from '../lib/hooks.js'

function Request({ withdrawal, reload }) {
  const { id, investor, email, currency, amountMinor, bankName, accountNumber, accountName, balanceMinor, createdAt } = withdrawal
  const [step, setStep] = useState(null) // null, 'paid' or 'rejected'
  const { copied, copy } = useCopy()
  const amount = formatMoney(amountMinor, currency)
  const { run, busy, error } = useAction(async note => {
    await api.post(`/admin/withdrawals/${id}`, { status: step, note })
    await reload()
  })
  return (
    <article className="p-card p-request">
      <div className="p-request-head">
        <h3>{amount}</h3>
        <p className="p-muted small">Request {id} · {formatDate(createdAt)}</p>
      </div>
      {balanceMinor < 0 && (
        <Notice>Do not pay this yet. A purchase behind this money was refunded, so {investor}’s balance is {formatMoney(balanceMinor, currency)}.</Notice>
      )}
      <dl className="p-summary">
        <div><dt>Bank</dt><dd>{bankName}</dd></div>
        <div><dt>Account number</dt><dd>{accountNumber} <button type="button" className="p-copy" onClick={() => copy(accountNumber)} aria-live="polite">{copied ? 'Copied' : 'Copy'}</button></dd></div>
        <div><dt>Account name</dt><dd>{accountName}</dd></div>
        <div><dt>Investor</dt><dd>{investor}<br /><span className="p-muted small">{email}</span></dd></div>
      </dl>
      {step ? (
        <form onSubmit={event => { event.preventDefault(); run(new FormData(event.currentTarget).get('note')) }}>
          {step === 'paid'
            ? <p>Have you already sent {amount} to {accountName}? This can’t be undone.</p>
            : (
              <div className="p-field">
                <label htmlFor={`note-${id}`}>Why are you rejecting it?</label>
                <input id={`note-${id}`} name="note" required minLength={3} maxLength={200} autoComplete="off" autoFocus />
                <small>The investor sees this. The money goes back to their balance, so don’t reject a request you have paid.</small>
              </div>
            )}
          {error && <Notice>{error.message}</Notice>}
          <div className="p-earn-actions">
            <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : step === 'paid' ? 'Yes, I sent it' : 'Reject request'}</button>
            <button type="button" className="btn-ghost" onClick={() => setStep(null)} disabled={busy}>Go back</button>
          </div>
        </form>
      ) : (
        <div className="p-earn-actions">
          <button className="btn-primary" onClick={() => setStep('paid')}>Mark as paid</button>
          <button className="btn-ghost" onClick={() => setStep('rejected')}>Reject</button>
        </div>
      )}
    </article>
  )
}

function History({ withdrawals }) {
  return (
    <section>
      <h2>Dealt with</h2>
      <div className="p-card p-table-card">
        <table className="p-table p-labelled">
          <thead><tr><th>Date</th><th>Investor</th><th>To</th><th className="num">Amount</th><th>Status</th></tr></thead>
          <tbody>
            {withdrawals.map(({ id, updatedAt, investor, bankName, accountNumber, amountMinor, currency, status, note, handledBy }) => (
              <tr key={id}>
                <td data-label="Date">{formatDate(updatedAt)}</td>
                <td data-label="Investor"><span className="p-value">{investor}</span></td>
                <td data-label="To"><span className="p-value">{bankName} ···{accountNumber.slice(-4)}</span></td>
                <td data-label="Amount" className="num">{formatMoney(amountMinor, currency)}</td>
                <td data-label="Status">
                  <span className="p-value">
                    <span className={`p-status ${status}`}>{status === 'paid' ? '✓ Paid' : '– Rejected'}</span>
                    {note && <small>{note}</small>}
                    {handledBy && <small>by {handledBy}</small>}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Withdrawals() {
  const { data, error, reload } = useApi('/admin/withdrawals')
  if (!data) {
    if (!error) return <p className="p-muted">Loading…</p>
    return <div className="p-narrow"><Notice>{error.message}</Notice><button className="btn-ghost" onClick={reload}>Try again</button></div>
  }
  const open = data.withdrawals.filter(({ status }) => status === 'requested')
  const closed = data.withdrawals.filter(({ status }) => status !== 'requested')
  return (
    <>
      <p className="p-muted">Send each one by bank transfer first, checking that your bank shows the same account name. Then mark it as paid.</p>
      {error && <Notice>{error.message}</Notice>}
      <section>
        <h2>Waiting to be paid{open.length > 0 && ` (${open.length})`}</h2>
        {open.length
          ? <div className="p-certs">{open.map(withdrawal => <Request key={withdrawal.id} withdrawal={withdrawal} reload={reload} />)}</div>
          : <p className="p-muted">Nothing to pay right now.</p>}
      </section>
      {closed.length > 0 && <History withdrawals={closed} />}
    </>
  )
}

export default function Admin({ page }) {
  const { user } = useAuth()
  if (!user.admin) return <Navigate to="/dashboard" replace />
  return (
    <>
      <h1>Admin</h1>
      <nav className="segmented p-subnav" aria-label="Admin">
        <NavLink to="/admin" end>Withdrawals</NavLink>
        <NavLink to="/admin/equity">Equity</NavLink>
      </nav>
      {!user.twoFactor && (
        <Notice tone="info">These pages show investors’ private details. <Link to="/security">Turn on Google Authenticator</Link> to open them.</Notice>
      )}
      {user.twoFactor && (page === 'equity' ? <AdminEquity /> : <Withdrawals />)}
    </>
  )
}

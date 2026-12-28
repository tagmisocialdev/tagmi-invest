import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MIN_WITHDRAWAL_MINOR, formatMoney, parseMoney } from '../../shared/offering.js'
import { USERNAME_HINT, USERNAME_PATTERN } from '../../shared/username.js'
import { api } from '../lib/api.js'
import { formatDate } from '../lib/date.js'
import { useAction, useAuth } from '../lib/hooks.js'
import { formatTyped } from '../lib/number.js'
import CodeField from './CodeField.jsx'
import NumberInput from './NumberInput.jsx'
import { Notice } from './Portal.jsx'
import Segmented from './Segmented.jsx'

/** Offered to accounts made before usernames existed. */
export function ChooseUsername({ onDone }) {
  const { run, busy, error } = useAction(async username => {
    await api.post('/username', { username })
    await onDone()
  })
  return (
    <form className="p-username" onSubmit={event => { event.preventDefault(); run(new FormData(event.currentTarget).get('username')) }}>
      <div className="p-field">
        <label htmlFor="username">Make your code your username</label>
        <div className="p-share">
          <input id="username" name="username" required pattern={USERNAME_PATTERN} title={USERNAME_HINT} maxLength={20} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="yourname" />
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save username'}</button>
        </div>
        <small>{USERNAME_HINT} You can’t change it later. Links you already shared keep working.</small>
      </div>
      {error && <Notice>{error.message}</Notice>}
    </form>
  )
}

function WithdrawForm({ balances, onDone, onCancel }) {
  const { user } = useAuth()
  const currencies = Object.keys(balances)
  const [currency, setCurrency] = useState(currencies[0])
  const fullAmount = code => formatTyped(String(balances[code] / 100), 2)
  const [amount, setAmount] = useState(() => fullAmount(currency))
  const minor = parseMoney(amount)
  const minimum = MIN_WITHDRAWAL_MINOR[currency]
  let problem = null
  if (minor === null) problem = 'Enter an amount.'
  else if (minor > balances[currency]) problem = `You have ${formatMoney(balances[currency], currency)}.`
  else if (minor < minimum) problem = `The smallest withdrawal is ${formatMoney(minimum, currency)}.`

  const { run, busy, error } = useAction(async data => {
    await api.post('/withdrawals', { ...data, currency, amountMinor: minor })
    await onDone()
  })
  return (
    <form className="p-narrow p-withdraw" onSubmit={event => { event.preventDefault(); run(Object.fromEntries(new FormData(event.currentTarget))) }}>
      {currencies.length > 1 && (
        <Segmented label="Withdraw from" options={currencies.map(code => ({ value: code, label: code }))} value={currency} onChange={code => { setCurrency(code); setAmount(fullAmount(code)) }} />
      )}
      <div className="p-field">
        <label htmlFor="amount">Amount ({currency})</label>
        <NumberInput id="amount" decimals={2} value={amount} onValueChange={setAmount} aria-describedby="amount-hint" required />
        <small id="amount-hint" className={problem ? 'bad' : ''} aria-live="polite">{problem ?? `You have ${formatMoney(balances[currency], currency)}.`}</small>
      </div>
      <div className="p-field"><label htmlFor="bankName">Bank</label><input id="bankName" name="bankName" required minLength={2} maxLength={60} autoComplete="off" /></div>
      <div className="p-field">
        <label htmlFor="accountNumber">Account number</label>
        <input id="accountNumber" name="accountNumber" required inputMode="numeric" pattern="\d{10}" title="10 digits" maxLength={10} autoComplete="off" />
        <small>{currency === 'USD' ? 'The 10-digit number of a Nigerian account that accepts US dollars.' : '10 digits.'}</small>
      </div>
      <div className="p-field"><label htmlFor="accountName">Name on the account</label><input id="accountName" name="accountName" defaultValue={user.name} required minLength={2} maxLength={80} autoComplete="off" /></div>
      <CodeField />
      {error && <Notice>{error.message}</Notice>}
      <button className="btn-primary lg p-wide" disabled={busy || Boolean(problem)}>{busy ? 'Sending request…' : problem ? 'Request withdrawal' : `Request ${formatMoney(minor, currency)}`}</button>
      <button type="button" className="btn-ghost p-wide" onClick={onCancel} disabled={busy}>Not now</button>
    </form>
  )
}

/** Where referral earnings can go: into more units, or to a bank account. */
export function UseEarnings({ balances, withdrawals, reload }) {
  const { user } = useAuth()
  const [withdrawing, setWithdrawing] = useState(false)
  const open = new Set(withdrawals.filter(({ status }) => status === 'requested').map(({ currency }) => currency))
  const available = Object.entries(balances).filter(([, minor]) => minor > 0)
  const withdrawable = Object.fromEntries(available.filter(([currency, minor]) => !open.has(currency) && minor >= MIN_WITHDRAWAL_MINOR[currency]))
  const canWithdraw = Object.keys(withdrawable).length > 0
  if (!available.length) return null
  const minimums = Object.entries(MIN_WITHDRAWAL_MINOR).map(([currency, minor]) => formatMoney(minor, currency)).join(' or ')
  return (
    <section className="p-card">
      <h2>Use your earnings</h2>
      {withdrawing && canWithdraw ? (
        <WithdrawForm balances={withdrawable} onCancel={() => setWithdrawing(false)} onDone={async () => { await reload(); setWithdrawing(false) }} />
      ) : (
        <>
          <p className="p-muted">Buy more TagMi units with them, or withdraw them to your bank account.</p>
          <div className="p-earn-actions">
            <Link className="btn-primary" to={`/invest?pay=earnings&currency=${available[0][0]}`}>Buy units</Link>
            {canWithdraw && (user.twoFactor
              ? <button className="btn-ghost" onClick={() => setWithdrawing(true)}>Withdraw</button>
              : <Link className="btn-ghost" to="/security">Withdraw</Link>)}
          </div>
          {canWithdraw && !user.twoFactor && <p className="p-muted small">To withdraw, turn on Google Authenticator first.</p>}
          {!canWithdraw && <p className="p-muted small">{open.size ? 'You can ask for another withdrawal once the current one is paid.' : `You can withdraw from ${minimums}.`}</p>}
        </>
      )}
    </section>
  )
}

const STATUS = { requested: ['pending', '◷', 'Being processed'], paid: ['paid', '✓', 'Paid'], rejected: ['void', '–', 'Returned to balance'] }

export function Withdrawals({ withdrawals }) {
  if (!withdrawals.length) return null
  return (
    <section>
      <h2>Withdrawals</h2>
      <div className="p-card p-table-card">
        <table className="p-table p-labelled">
          <thead><tr><th>Date</th><th>To</th><th className="num">Amount</th><th>Status</th></tr></thead>
          <tbody>
            {withdrawals.map(({ createdAt, bankName, accountEnding, amountMinor, currency, status, note }, index) => {
              const [tone, icon, label] = STATUS[status]
              return (
                <tr key={index}>
                  <td data-label="Date">{formatDate(createdAt)}</td>
                  <td data-label="To"><span className="p-value">{bankName} ···{accountEnding}</span></td>
                  <td data-label="Amount" className="num">{formatMoney(amountMinor, currency)}</td>
                  <td data-label="Status"><span className="p-value"><span className={`p-status ${tone}`}><span aria-hidden="true">{icon}</span> {label}</span>{note && <small>{note}</small>}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

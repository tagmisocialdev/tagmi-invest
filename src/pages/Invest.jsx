import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  MAX_UNITS_PER_ORDER, costMinor, formatEquity, formatMoney, formatUnits, parseUnits, unitsForBudget, unitsProblem,
} from '../../shared/offering.js'
import CodeField from '../components/CodeField.jsx'
import { InvestorDocLink } from '../components/InvestorDocument.jsx'
import { Notice } from '../components/Portal.jsx'
import Segmented from '../components/Segmented.jsx'
import Steps from '../components/Steps.jsx'
import { QuickPicks, UnitStepper } from '../components/UnitPicker.jsx'
import { api } from '../lib/api.js'
import { openCheckout, useAction, useApi, useAuth } from '../lib/hooks.js'
import { formatTyped } from '../lib/number.js'

function OrderForm({ offering, reload, balances }) {
  const { user } = useAuth()
  const { rates, priceUsdCents, unitsAvailable: available, agreement } = offering
  const [params, setParams] = useSearchParams()
  const [currency, setCurrency] = useState(() => (Object.hasOwn(rates, params.get('currency') ?? '') ? params.get('currency') : 'USD'))
  const navigate = useNavigate()
  const hasEarnings = Object.values(balances).some(minor => minor > 0)
  const [payWith, setPayWith] = useState(() => (hasEarnings && params.get('pay') === 'earnings' ? 'earnings' : 'card'))
  const withEarnings = payWith === 'earnings'
  const balance = balances[currency] ?? 0
  const [text, setText] = useState(() => {
    if (params.get('units')) return formatTyped(params.get('units')) || '10'
    if (!withEarnings) return '10'
    return formatUnits(Math.max(1, Math.min(MAX_UNITS_PER_ORDER, available, unitsForBudget(balance, currency, rates, priceUsdCents))), false)
  })
  const [holderName, setHolderName] = useState(user.name)
  const [accepted, setAccepted] = useState(false)
  const [address, setAddress] = useState('')
  // The version, not just a tick, so that a newer agreement has to be accepted again.
  const [agreedVersion, setAgreedVersion] = useState(null)

  const units = parseUnits(text)
  const problem = unitsProblem(units, available)
  const total = problem ? null : costMinor(units, currency, rates, priceUsdCents)
  const short = withEarnings && total !== null && total > balance
  const setUnits = value => setText(formatUnits(value, false))

  const pay = useAction(async code => {
    let link, txRef
    try {
      ({ link, txRef } = await api.post('/orders', {
        units, currency, holderName, accepted, expectedAmountMinor: total, payWith, code,
        ...(agreement && { address, agreementVersion: agreedVersion }),
      }))
    } catch (error) {
      reload()
      throw error
    }
    if (withEarnings) return navigate(`/payment/callback?tx_ref=${txRef}`, { replace: true })
    // Keeps this order on screen if they come back from the payment page.
    setParams({ units, currency }, { replace: true })
    await openCheckout(link)
  })

  let payLabel = 'Continue to payment'
  if (pay.busy) payLabel = withEarnings ? 'Buying…' : 'Opening secure checkout…'
  else if (!problem) payLabel = withEarnings ? `Use ${formatMoney(total, currency)} of earnings` : `Pay ${formatMoney(total, currency)}`

  return (
    <form className="p-invest" onSubmit={event => { event.preventDefault(); pay.run(new FormData(event.currentTarget).get('code') ?? undefined) }}>
      <div className="p-card">
        <div className="p-field">
          <label htmlFor="units">How many units?</label>
          <UnitStepper
            id="units" text={text} units={units} available={available} onText={setText} onUnits={setUnits}
            invalid={Boolean(problem)} describedBy="units-hint"
          />
          <small id="units-hint" className={problem ? 'bad' : ''} aria-live="polite">{problem ?? `${formatUnits(available)} available`}</small>
          <QuickPicks units={units} available={available} onUnits={setUnits} />
        </div>

        {hasEarnings && (
          <div className="p-field">
            <span>Pay with</span>
            <Segmented
              label="Pay with" value={payWith} onChange={setPayWith}
              options={[{ value: 'card', label: 'Card or bank' }, { value: 'earnings', label: 'Referral earnings' }]}
            />
            {withEarnings && <small className={short ? 'bad' : ''} aria-live="polite">You have {formatMoney(Math.max(0, balance), currency)} in {currency} earnings{short ? ', which is not enough for this order.' : '.'}</small>}
          </div>
        )}

        {Object.keys(rates).length > 1 && (
          <div className="p-field">
            <span>Pay in</span>
            <Segmented label="Pay in" options={Object.keys(rates).map(code => ({ value: code, label: code }))} value={currency} onChange={setCurrency} />
          </div>
        )}

        <div className="p-field">
          <label htmlFor="holder">Name on certificate</label>
          <input id="holder" value={holderName} onChange={event => setHolderName(event.target.value)} minLength={2} maxLength={80} autoComplete="name" required />
          <small>Check the spelling. It is printed exactly as typed and can’t be changed after you pay.</small>
        </div>

        {agreement && (
          <div className="p-field">
            <label htmlFor="address">Your address</label>
            <input id="address" value={address} onChange={event => setAddress(event.target.value)} minLength={10} maxLength={200} required />
            <small>Street, city, state and country. It goes in your copy of the Shareholders’ Agreement.</small>
          </div>
        )}
      </div>

      <aside className="p-card">
        <h2>Order summary</h2>
        <dl className="p-summary">
          <div><dt>{problem ? 'Units' : `${formatUnits(units)} × ${formatMoney(priceUsdCents, 'USD')}`}</dt><dd>{problem ? '–' : formatMoney(units * priceUsdCents, 'USD')}</dd></div>
          {currency !== 'USD' && <div><dt>Exchange rate</dt><dd>$1 = {formatMoney(rates[currency] * 100, currency)}</dd></div>}
          <div><dt>Your equity</dt><dd>{problem ? '–' : formatEquity(units)}</dd></div>
          <div className="total"><dt>Total</dt><dd>{problem ? '–' : formatMoney(total, currency)}</dd></div>
        </dl>
        <label className="p-check">
          <input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} required />
          <span>
            I have read the <InvestorDocLink>Investor Information Document</InvestorDocLink>. I understand that projections are not guaranteed and that I could lose the money I invest.
          </span>
        </label>
        {agreement && (
          <label className="p-check">
            <input
              type="checkbox" checked={agreedVersion === agreement.version}
              onChange={event => setAgreedVersion(event.target.checked ? agreement.version : null)} required
            />
            <span>
              I have read the <a href="/api/agreements/current.pdf" target="_blank">Shareholders’ Agreement</a> and agree to be bound by it once my shares are issued.
            </span>
          </label>
        )}
        {withEarnings && user.twoFactor && <CodeField />}
        {pay.error && <Notice>{pay.error.message}</Notice>}
        <button className="btn-primary lg p-wide" disabled={pay.busy || Boolean(problem) || short}>
          {payLabel}
        </button>
        <p className="p-muted small">{withEarnings ? 'Your certificate is issued right away. This can’t be undone.' : 'You will pay on Flutterwave’s secure page. Your units are held for 30 minutes.'}</p>
      </aside>
    </form>
  )
}

export default function Invest() {
  const { referralsOpen } = useAuth()
  const { data: offering, error, reload } = useApi('/offering')
  const referrals = useApi(referralsOpen ? '/referrals' : null)
  // If earnings can't be loaded, buying by card still works.
  if (!offering || (referralsOpen && !referrals.data && !referrals.error)) {
    if (!error) return <p className="p-muted">Loading…</p>
    return <div className="p-narrow"><Notice>{error.message}</Notice><button className="btn-ghost" onClick={reload}>Try again</button></div>
  }

  let content
  if (!offering.paymentsOpen) {
    content = <Notice tone="info">Payments are not open yet. Please check back soon.</Notice>
  } else if (offering.unitsAvailable === 0) {
    content = (
      <>
        <Notice tone="info">No units are available right now. Units held for unfinished payments are released after 30 minutes.</Notice>
        <Link to="/dashboard" className="btn-ghost">Go to dashboard</Link>
      </>
    )
  } else {
    content = <OrderForm offering={offering} balances={referrals.data?.balances ?? {}} reload={() => { reload(); referrals.reload() }} />
  }
  return (
    <>
      <Steps current={2} />
      <h1>Review your order</h1>
      {offering.testPayments && <Notice tone="info">Test mode: no real money is taken and certificates are marked as not valid.</Notice>}
      {content}
    </>
  )
}

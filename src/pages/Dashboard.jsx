import { Link } from 'react-router-dom'
import { formatEquity, formatMoney, formatUnits } from '../../shared/offering.js'
import CancelOrder from '../components/CancelOrder.jsx'
import { Notice } from '../components/Portal.jsx'
import { api } from '../lib/api.js'
import { formatDate } from '../lib/date.js'
import { openCheckout, useAction, useApi, useAuth } from '../lib/hooks.js'

const STATUS = {
  pending: ['◷', 'Awaiting payment'],
  paid: ['✓', 'Paid'],
  review: ['!', 'Under review'],
  expired: ['–', 'Expired'],
  failed: ['✕', 'Not started'],
  cancelled: ['–', 'Cancelled'],
}

const orderTotal = order => formatMoney(order.amountMinor, order.currency)

function usePayment(order, reload) {
  const resume = useAction(async () => openCheckout((await api.post(`/orders/${order.txRef}/resume`)).link))
  const check = useAction(async () => {
    const result = await api.post(`/orders/${order.txRef}/check`)
    await reload()
    if (result.order.status === 'pending') throw new Error('No payment received yet. Bank transfers can take a while.')
  })
  return { resume, check, error: resume.error ?? check.error }
}

/** The most recent unfinished order, given the prominence a half-done purchase deserves. */
function UnfinishedOrder({ order, reload }) {
  const { resume, check, error } = usePayment(order, reload)
  return (
    <section className="p-card p-unfinished">
      <div>
        <h2>Finish buying {formatUnits(order.units)}</h2>
        <p className="p-muted">{orderTotal(order)} · started {formatDate(order.createdAt)}</p>
      </div>
      <div className="p-unfinished-actions">
        <button className="btn-ghost" onClick={check.run} disabled={check.busy}>{check.busy ? 'Checking…' : 'I have already paid'}</button>
        <button className="btn-primary" onClick={resume.run} disabled={resume.busy}>{resume.busy ? 'Opening…' : `Pay ${orderTotal(order)}`}</button>
      </div>
      <CancelOrder order={order} onDone={reload} />
      {error && <Notice>{error.message}</Notice>}
    </section>
  )
}

function OrderActions({ order, reload }) {
  const { resume, check, error } = usePayment(order, reload)
  if (order.certificateNumber) return <a href={`/api/certificates/${order.certificateNumber}.pdf`}>Certificate No. {order.certificateNumber}</a>
  if (order.status === 'review') return <code>{order.txRef}</code>
  if (order.status !== 'pending') return <Link to={`/invest?units=${order.units}&currency=${order.currency}`}>Buy again</Link>
  return (
    <>
      <button onClick={resume.run} disabled={resume.busy}>Pay now</button>
      <button onClick={check.run} disabled={check.busy}>{check.busy ? 'Checking…' : 'I have paid'}</button>
      <CancelOrder order={order} onDone={reload} />
      {error && <small className="bad" role="alert">{error.message}</small>}
    </>
  )
}

function OrderTable({ orders, reload }) {
  return (
    <div className="p-card p-table-card">
      <table className="p-table p-payments">
        <thead><tr><th>Date</th><th className="num">Units</th><th className="num">Amount</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {orders.map(order => {
            const [icon, label] = order.paidWithEarnings ? ['✓', 'Paid with earnings'] : STATUS[order.status]
            return (
              <tr key={order.txRef}>
                <td className="p-date">{formatDate(order.createdAt)}</td>
                <td className="num p-units">{formatUnits(order.units, false)}<span className="p-unit-noun"> {order.units === 1 ? 'unit' : 'units'}</span></td>
                <td className="num p-amount">{orderTotal(order)}</td>
                <td className="p-state"><span className={`p-status ${order.status}`}><span aria-hidden="true">{icon}</span> {label}</span></td>
                <td className="p-actions"><OrderActions order={order} reload={reload} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Certificate({ certificate: { number, holderName, units, issuedAt, isTest, hasAgreement } }) {
  return (
    <article className="p-card p-cert">
      <a href={`/api/certificates/${number}.png`} target="_blank" rel="noopener noreferrer">
        <img className="p-cert-image" src={`/api/certificates/${number}.png`} alt={`Share certificate No. ${number}, open full size`} width="1440" height="876" />
      </a>
      <div className="p-cert-row">
        <div>
          <h3>Certificate No. {number}{isTest && ' (test)'}</h3>
          <p className="p-muted small">{holderName} · {formatUnits(units, false)} {units === 1 ? 'share' : 'shares'} · {formatDate(issuedAt)}</p>
        </div>
        <div className="p-cert-links">
          {hasAgreement && <a className="btn-ghost" href={`/api/agreements/${number}.pdf`}>Agreement</a>}
          <a className="btn-ghost" href={`/api/certificates/${number}.pdf`}>Download PDF</a>
        </div>
      </div>
    </article>
  )
}

/** Equity given by TagMi. It has no certificate, because TagMi can remove it. */
function Allocations({ allocations }) {
  return (
    <section>
      <h2>Allocated to you by TagMi</h2>
      <div className="p-card p-table-card">
        <table className="p-table p-labelled">
          <thead><tr><th>Date</th><th>For</th><th className="num">Units</th><th className="num">Equity</th></tr></thead>
          <tbody>
            {allocations.map(({ id, createdAt, reason, units }) => (
              <tr key={id}>
                <td data-label="Date">{formatDate(createdAt)}</td>
                <td data-label="For"><span className="p-value">{reason}</span></td>
                <td data-label="Units" className="num">{formatUnits(units, false)}</td>
                <td data-label="Equity" className="num">{formatEquity(units)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Welcome() {
  return (
    <section className="p-card p-welcome">
      <h2>Buy your first units</h2>
      <p className="p-muted">Choose an amount, pay online, and your share certificate appears here once the payment is confirmed.</p>
      <Link to="/invest" className="btn-primary lg">Buy units</Link>
    </section>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const { data, error, reload } = useApi('/dashboard')

  if (!data) {
    if (!error) return <p className="p-muted">Loading…</p>
    return <div className="p-narrow"><Notice>{error.message}</Notice><button className="btn-ghost" onClick={reload}>Try again</button></div>
  }

  const { units, allocations, investedUsdCents, orders, certificates, supportEmail } = data
  const unfinished = orders.find(order => order.status === 'pending')
  const tiles = [
    ['Units owned', formatUnits(units, false)],
    ['Equity', formatEquity(units)],
    ['Invested', formatMoney(investedUsdCents, 'USD')],
    ['Certificates', certificates.length],
  ]
  return (
    <>
      <div className="p-title-row">
        <div>
          <h1>Your investment</h1>
          <p className="p-muted">{user.name}</p>
        </div>
        {units > 0 && <Link to="/invest" className="btn-primary">Buy more units</Link>}
      </div>
      {error && <Notice>{error.message}</Notice>}
      {orders.some(order => order.status === 'review') && (
        <Notice tone="info">
          We received a payment that needs a manual check. Please do not pay again.
          {supportEmail && <> Contact <a href={`mailto:${supportEmail}`}>{supportEmail}</a> with the reference shown below.</>}
        </Notice>
      )}

      {unfinished && <UnfinishedOrder key={unfinished.txRef} order={unfinished} reload={reload} />}
      {!orders.length && !units && <Welcome />}

      {units > 0 && (
        <>
          <dl className="p-card p-holdings">
            {tiles.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {allocations.length > 0 && <Allocations allocations={allocations} />}
          {certificates.length > 0 && (
            <section>
              <h2>Share certificates</h2>
              <div className="p-certs">{certificates.map(certificate => <Certificate key={certificate.number} certificate={certificate} />)}</div>
            </section>
          )}
        </>
      )}

      {orders.length > 0 && (
        <section>
          <h2>Payments</h2>
          <OrderTable orders={orders} reload={reload} />
        </section>
      )}
    </>
  )
}

import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatMoney, formatUnits } from '../../shared/offering.js'
import CancelOrder from '../components/CancelOrder.jsx'
import { Notice } from '../components/Portal.jsx'
import Steps from '../components/Steps.jsx'
import { api } from '../lib/api.js'
import { openCheckout, useAction } from '../lib/hooks.js'

const ATTEMPTS = 5
const WAIT_MS = 3000

function ResumeButton({ order }) {
  const resume = useAction(async () => openCheckout((await api.post(`/orders/${order.txRef}/resume`)).link))
  return (
    <>
      {resume.error && <Notice>{resume.error.message}</Notice>}
      <button className="btn-primary lg p-wide" onClick={resume.run} disabled={resume.busy}>
        {resume.busy ? 'Opening secure checkout…' : `Pay ${formatMoney(order.amountMinor, order.currency)}`}
      </button>
    </>
  )
}

/** The query string only says which order to look up. The server asks Flutterwave what happened. */
export default function PaymentCallback() {
  const [params] = useSearchParams()
  const txRef = params.get('tx_ref')
  const transactionId = params.get('transaction_id')
  const cancelled = ['cancelled', 'failed'].includes(params.get('status'))
  const [{ order, error, checking }, setState] = useState({ order: null, error: null, checking: true })

  useEffect(() => {
    if (!txRef) return
    let timer
    let current = true
    const check = attempt => api.post(`/orders/${encodeURIComponent(txRef)}/check`, { transactionId }).then(
      result => {
        if (!current) return
        const finished = result.order.status !== 'pending' || cancelled || attempt === ATTEMPTS
        setState({ order: result.order, error: null, checking: !finished })
        if (!finished) timer = setTimeout(check, WAIT_MS, attempt + 1)
      },
      error => { if (current) setState({ order: null, error, checking: false }) },
    )
    check(1)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [txRef, transactionId, cancelled])

  const dashboard = <Link to="/dashboard" className="btn-primary lg p-wide">Go to dashboard</Link>
  let content
  if (!txRef) {
    content = <><h1>No payment to check</h1>{dashboard}</>
  } else if (error) {
    content = <><h1>We could not check this payment</h1><Notice>{error.message}</Notice>{dashboard}</>
  } else if (checking) {
    content = <><h1>Confirming your payment…</h1><p className="p-muted">This usually takes a few seconds.</p></>
  } else if (order.status === 'paid') {
    content = (
      <>
        <h1>You own {formatUnits(order.units)} of TagMi</h1>
        <p className="p-muted">
          {order.paidWithEarnings ? 'Paid with your referral earnings.' : 'Your payment is confirmed.'} Certificate No. {order.certificateNumber} for {formatUnits(order.units, false)} ordinary {order.units === 1 ? 'share' : 'shares'} has been issued to {order.holderName}.
        </p>
        <img className="p-cert-image" src={`/api/certificates/${order.certificateNumber}.png`} alt={`Share certificate No. ${order.certificateNumber}`} />
        <a href={`/api/certificates/${order.certificateNumber}.pdf`} className="btn-primary lg p-wide">Download PDF</a>
        {order.hasAgreement && <a href={`/api/agreements/${order.certificateNumber}.pdf`} className="btn-ghost p-wide">Download your Shareholders’ Agreement</a>}
        <Link to="/dashboard" className="btn-ghost p-wide">Go to dashboard</Link>
      </>
    )
  } else if (order.status === 'review') {
    content = (
      <>
        <h1>Payment received, under review</h1>
        <p className="p-muted">We have your payment but could not issue the shares automatically. Do not pay again. Contact support with reference <code>{order.txRef}</code>.</p>
        {dashboard}
      </>
    )
  } else if (order.status === 'pending') {
    content = (
      <>
        <h1>{cancelled ? 'Payment not completed' : 'Payment not confirmed yet'}</h1>
        <p className="p-muted">
          {cancelled
            ? `This order for ${formatUnits(order.units)} is not paid. You can pay now, or finish later from your dashboard.`
            : 'Bank transfers can take a while. If you have paid, your certificate will appear in your dashboard automatically, so do not pay again.'}
        </p>
        {cancelled
          ? <><ResumeButton order={order} /><Link to="/dashboard" className="btn-ghost p-wide">Finish later</Link></>
          : dashboard}
        <CancelOrder order={order} onDone={updated => setState({ order: updated, error: null, checking: false })} />
      </>
    )
  } else {
    content = <><h1>This order is closed</h1><p className="p-muted">{order.status === 'cancelled' ? 'You cancelled it and were not charged.' : 'It was not paid in time, so the units were released.'}</p><Link to={`/invest?units=${order.units}&currency=${order.currency}`} className="btn-primary lg p-wide">Start again</Link></>
  }
  return (
    <div className="p-narrow p-card" aria-live="polite">
      {txRef && <Steps current={order?.status === 'paid' ? 5 : 3} />}
      {content}
    </div>
  )
}

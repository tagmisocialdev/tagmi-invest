import { useState } from 'react'
import { api } from '../lib/api.js'
import { useAction } from '../lib/hooks.js'

/** Cancels an unpaid order after a second click. The server checks with Flutterwave that it really is unpaid. */
export default function CancelOrder({ order, onDone }) {
  const [asking, setAsking] = useState(false)
  const cancel = useAction(async () => {
    const result = await api.post(`/orders/${order.txRef}/cancel`)
    await onDone(result.order)
  })
  if (!asking) return <button type="button" className="p-cancel" onClick={() => setAsking(true)}>Cancel order</button>
  return (
    <div className="p-cancel-ask" role="group" aria-label="Cancel this order?">
      <p>Cancel this order? If you have already sent the money, keep it and choose “I have paid” on your dashboard.</p>
      <button type="button" className="p-cancel danger" onClick={cancel.run} disabled={cancel.busy}>{cancel.busy ? 'Cancelling…' : 'Yes, cancel order'}</button>
      <button type="button" className="p-cancel" onClick={() => setAsking(false)} disabled={cancel.busy} autoFocus>Keep order</button>
      {cancel.error && <small className="bad" role="alert">{cancel.error.message}</small>}
    </div>
  )
}

import { createHash, timingSafeEqual } from 'node:crypto'

const sha256 = text => createHash('sha256').update(text).digest()

/** Client for Flutterwave's v3 hosted checkout ("Flutterwave Standard"). */
export function createFlutterwave({ secretKey, webhookHash, baseUrl }) {
  async function call(path, options = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20_000),
    })
    const body = await response.json().catch(() => null)
    return { ok: response.ok && body?.status === 'success', httpStatus: response.status, body }
  }

  async function verify(path) {
    const { ok, httpStatus, body } = await call(path)
    if (ok && body.data) return body.data
    // "No such transaction" simply means nobody has paid yet. Anything else is a real fault.
    if ((httpStatus === 400 || httpStatus === 404) && /no transaction|not found/i.test(body?.message ?? '')) return null
    throw new Error(`Flutterwave verification failed (HTTP ${httpStatus}): ${body?.message ?? 'no message'}`)
  }

  return {
    configured: Boolean(secretKey),

    async createCheckout({ txRef, amount, currency, redirectUrl, customer, description }) {
      const { ok, httpStatus, body } = await call('/payments', {
        method: 'POST',
        body: JSON.stringify({
          tx_ref: txRef,
          amount,
          currency,
          redirect_url: redirectUrl,
          customer,
          customizations: { title: 'TagMi', description },
        }),
      })
      if (!ok || !body.data?.link) {
        throw new Error(`Flutterwave checkout failed (HTTP ${httpStatus}): ${body?.message ?? 'no message'}`)
      }
      return body.data.link
    },

    /** Closes a checkout page so nobody can pay on it any more. Safe to repeat. */
    async disableCheckout(link) {
      const { ok, httpStatus, body } = await call('/payments/link/disable', { method: 'POST', body: JSON.stringify({ link }) })
      if (ok || /currently inactive/i.test(body?.message ?? '')) return
      throw new Error(`Flutterwave could not disable a checkout (HTTP ${httpStatus}): ${body?.message ?? 'no message'}`)
    },

    verifyById: id => verify(`/transactions/${encodeURIComponent(id)}/verify`),
    verifyByReference: txRef => verify(`/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`),

    isGenuineWebhook(signature) {
      if (!webhookHash || typeof signature !== 'string') return false
      return timingSafeEqual(sha256(signature), sha256(webhookHash))
    },
  }
}

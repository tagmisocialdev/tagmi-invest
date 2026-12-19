const KEY = 'tagmi_ref'

/** Remembers who invited this visitor, since they may look around for days before signing up. */
export function rememberReferral() {
  const code = new URLSearchParams(window.location.search).get('ref')
  if (!/^[a-z\d]{8}$/i.test(code ?? '')) return
  try {
    localStorage.setItem(KEY, code.toUpperCase())
  } catch {
    // Storage is blocked; they can still type the code when they sign up.
  }
}

export function savedReferral() {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

export function forgetReferral() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was stored.
  }
}

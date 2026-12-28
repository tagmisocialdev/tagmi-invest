import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from './api.js'

export const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

/** Loads a GET endpoint. `data` is null until the first response arrives. A null path loads nothing. */
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null })
  const load = useCallback(async () => path && api.get(path).then(
    data => setState({ data, error: null }),
    error => setState(previous => ({ ...previous, error })),
  ), [path])
  useEffect(() => { load() }, [load])
  return { ...state, reload: load }
}

/**
 * Sends the browser to Flutterwave. The promise stays pending so the button stays busy, and only
 * resolves if the visitor comes back with the Back button and the page is restored from memory.
 */
export function openCheckout(link) {
  window.location.assign(link)
  return new Promise(resolve => window.addEventListener('pageshow', resolve, { once: true }))
}

/** Wraps a submit handler with busy and error state. */
export function useAction(action) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async (...args) => {
    setBusy(true)
    setError(null)
    try {
      return await action(...args)
    } catch (failure) {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }
  return { run, busy, error }
}

/** Copies text, with `copied` true for two seconds afterwards. */
export function useCopy() {
  const [copied, setCopied] = useState(false)
  const copy = async text => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard access was refused; the text is still on screen to copy by hand.
    }
  }
  return { copied, copy }
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api.js'
import { AuthContext } from './hooks.js'

export default function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, referralsOpen: false, loading: true, error: null })

  const refresh = useCallback(() => api.get('/me').then(
    ({ user, referralsOpen }) => setState({ user, referralsOpen, loading: false, error: null }),
    error => setState(previous => ({ ...previous, user: null, loading: false, error })),
  ), [])
  useEffect(() => { refresh() }, [refresh])

  const value = useMemo(() => ({
    ...state,
    refresh,
    setUser: user => setState(previous => ({ ...previous, user, loading: false, error: null })),
    logout: async () => {
      await api.post('/logout')
      setState(previous => ({ ...previous, user: null, loading: false, error: null }))
    },
  }), [state, refresh])

  return <AuthContext value={value}>{children}</AuthContext>
}

import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { REFERRAL_PERCENTS, formatMoney, formatUnits, parseUnits, priceAt } from '../../shared/offering.js'
import { USERNAME_HINT, USERNAME_PATTERN } from '../../shared/username.js'
import CodeField from '../components/CodeField.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { Notice } from '../components/Portal.jsx'
import Steps from '../components/Steps.jsx'
import { api } from '../lib/api.js'
import { useAction, useAuth } from '../lib/hooks.js'
import { forgetReferral, savedReferral } from '../lib/referral.js'

/** Reminds someone who was sent here mid-purchase what they were buying. */
function PendingPurchase() {
  const { state } = useLocation()
  if (!state?.from?.startsWith('/invest')) return null
  const units = parseUnits(new URLSearchParams(state.from.split('?')[1]).get('units'))
  return (
    <>
      <Steps current={1} />
      {units > 0 && (
        <p className="p-intent">You are buying <strong>{formatUnits(units)}</strong> for <strong>{formatMoney(units * priceAt(), 'USD')}</strong>. You will review everything before you pay.</p>
      )}
    </>
  )
}

function AccountForm({ title, intro, fields, submitLabel, onSubmit, extra, children }) {
  const { run, busy, error } = useAction(onSubmit)
  return (
    <div className="p-narrow p-card">
      <PendingPurchase />
      <h1>{title}</h1>
      <p className="p-muted">{intro}</p>
      <form onSubmit={event => {
        event.preventDefault()
        run(Object.fromEntries(new FormData(event.currentTarget)))
      }}>
        {fields.map(({ label, hint, ...input }) => (
          <div key={input.name} className="p-field">
            <label htmlFor={input.name}>{label}</label>
            {input.type === 'password' ? <PasswordInput required id={input.name} {...input} /> : <input required id={input.name} {...input} />}
            {hint && <small>{hint}</small>}
          </div>
        ))}
        {extra}
        {error && <Notice>{error.message}</Notice>}
        <button className="btn-primary lg p-wide" disabled={busy}>{busy ? 'Please wait…' : submitLabel}</button>
      </form>
      <div className="p-form-links">{children}</div>
    </div>
  )
}

const EMAIL = { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }
const NEW_PASSWORD = {
  name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password', minLength: 10, maxLength: 200,
  hint: 'At least 10 characters.',
}

function useReturnPath() {
  const { state } = useLocation()
  return state?.from ?? '/dashboard'
}

export function Login() {
  const { user, setUser } = useAuth()
  const { state } = useLocation()
  const from = useReturnPath()
  // Set once the password is right but the account also needs a code. Kept in memory only.
  const [credentials, setCredentials] = useState(null)
  if (user) return <Navigate to={from} replace />
  if (credentials) {
    return (
      <AccountForm
        key="code"
        title="Enter your code"
        intro="Open Google Authenticator on your phone and type the 6 digits shown for TagMi."
        submitLabel="Log in"
        fields={[]}
        extra={<CodeField autoFocus />}
        onSubmit={async ({ code }) => setUser((await api.post('/login', { ...credentials, code })).user)}
      >
        <button type="button" className="p-text-button" onClick={() => setCredentials(null)}>Use a different account</button>
      </AccountForm>
    )
  }
  return (
    <AccountForm
      key="password"
      title="Log in"
      intro="See your units, payments and share certificates."
      submitLabel="Log in"
      fields={[EMAIL, { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' }]}
      onSubmit={async data => {
        const result = await api.post('/login', data)
        if (result.codeRequired) setCredentials(data)
        else setUser(result.user)
      }}
    >
      <Link to="/forgot-password" state={state}>Forgot password?</Link>
      <Link to="/register" state={state}>Create an account</Link>
    </AccountForm>
  )
}

export function Register() {
  const { user, setUser, referralsOpen } = useAuth()
  const { state } = useLocation()
  const from = useReturnPath()
  if (user) return <Navigate to={from} replace />
  return (
    <AccountForm
      title="Create your investor account"
      intro="You need an account to buy units and receive your certificate."
      submitLabel="Create account and continue"
      fields={[
        { name: 'name', label: 'Full legal name', autoComplete: 'name', minLength: 2, maxLength: 80, hint: 'You can confirm the name on your certificate before each payment.' },
        EMAIL,
        NEW_PASSWORD,
        ...(referralsOpen ? [{
          name: 'username', label: 'Username', pattern: USERNAME_PATTERN, title: USERNAME_HINT, maxLength: 20,
          autoComplete: 'off', autoCapitalize: 'none', spellCheck: false,
          hint: `This becomes your referral code after your first purchase, and can’t be changed later. ${USERNAME_HINT}`,
        }, {
          name: 'referralCode', label: 'Referral code (optional)', required: false, defaultValue: savedReferral(),
          autoComplete: 'off', autoCapitalize: 'none', spellCheck: false, maxLength: 21,
          hint: `Whoever invited you earns ${REFERRAL_PERCENTS[0]}% commission on your purchases, and up to ${REFERRAL_PERCENTS.length - 1} people above them earn less. You pay the same price.`,
        }] : []),
      ]}
      onSubmit={async data => {
        const { user: created } = await api.post('/register', data)
        forgetReferral()
        setUser(created)
      }}
    >
      <Link to="/login" state={state}>Already have an account? Log in</Link>
    </AccountForm>
  )
}

export function ForgotPassword() {
  const [sent, setSent] = useState(false)
  if (sent) {
    return (
      <div className="p-narrow p-card">
        <h1>Check your email</h1>
        <p className="p-muted">If that address has an account, a reset link is on its way. It works for one hour.</p>
        <div className="p-form-links"><Link to="/login">Back to log in</Link></div>
      </div>
    )
  }
  return (
    <AccountForm
      title="Reset your password"
      intro="Enter your email and we will send you a link."
      submitLabel="Send reset link"
      fields={[EMAIL]}
      onSubmit={async data => {
        await api.post('/forgot-password', data)
        setSent(true)
      }}
    >
      <Link to="/login">Back to log in</Link>
    </AccountForm>
  )
}

export function ResetPassword() {
  const { refresh } = useAuth()
  const { hash } = useLocation()
  const [done, setDone] = useState(false)
  if (done) {
    return (
      <div className="p-narrow p-card">
        <h1>Password changed</h1>
        <p className="p-muted">You have been logged out everywhere. Log in with your new password.</p>
        <Link to="/login" className="btn-primary lg p-wide">Log in</Link>
      </div>
    )
  }
  return (
    <AccountForm
      title="Choose a new password"
      intro="This replaces your old password."
      submitLabel="Save password"
      fields={[{ ...NEW_PASSWORD, label: 'New password' }]}
      onSubmit={async ({ password }) => {
        await api.post('/reset-password', { token: hash.slice(1), password })
        await refresh()
        setDone(true)
      }}
    >
      <Link to="/forgot-password">Request a new link</Link>
    </AccountForm>
  )
}

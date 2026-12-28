import { useState } from 'react'
import CodeField from '../components/CodeField.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { Notice } from '../components/Portal.jsx'
import { api } from '../lib/api.js'
import { useAction, useAuth, useCopy } from '../lib/hooks.js'

function Form({ onSubmit, submitLabel, busyLabel = 'Please wait…', danger = false, children }) {
  const { run, busy, error } = useAction(onSubmit)
  return (
    <form onSubmit={event => {
      event.preventDefault()
      run(Object.fromEntries(new FormData(event.currentTarget)))
    }}>
      {children}
      {error && <Notice>{error.message}</Notice>}
      <button className={`${danger ? 'btn-ghost' : 'btn-primary'} lg p-wide`} disabled={busy}>{busy ? busyLabel : submitLabel}</button>
    </form>
  )
}

const PasswordField = () => (
  <div className="p-field">
    <label htmlFor="password">Your TagMi password</label>
    <PasswordInput id="password" name="password" autoComplete="current-password" required />
  </div>
)

function ConfirmApp({ setup: { qr, uri, secret }, onEnabled }) {
  const { copied, copy } = useCopy()
  return (
    <>
      <h2>Connect the app</h2>
      <ol className="p-setup">
        <li>Install <strong>Google Authenticator</strong> from the App Store or Google Play.</li>
        <li>
          In the app, tap <strong>+</strong> and scan this code.
          <img className="p-qr" src={qr} alt="QR code for Google Authenticator" width="200" height="200" />
          <span>On this phone already? <a href={uri}>Open it in the app</a>, or choose “Enter a setup key” and paste this:</span>
          <code className="p-key">{secret.match(/.{1,4}/g).join(' ')}</code>
          <button type="button" className="btn-ghost" onClick={() => copy(secret)} aria-live="polite">{copied ? 'Copied' : 'Copy key'}</button>
        </li>
        <li>Type the 6 digits the app shows.</li>
      </ol>
      <Form submitLabel="Turn on" onSubmit={async data => onEnabled((await api.post('/authenticator/enable', data)).recoveryCodes)}>
        <CodeField recovery={false} />
      </Form>
    </>
  )
}

function RecoveryCodes({ codes, onDone }) {
  const { copied, copy } = useCopy()
  return (
    <>
      <h2>Save your recovery codes</h2>
      <p className="p-muted">Google Authenticator is on. If you lose your phone, each of these codes logs you in once. Keep them somewhere safe: they will not be shown again.</p>
      <ul className="p-recovery">{codes.map(code => <li key={code}><code>{code}</code></li>)}</ul>
      <button className="btn-ghost p-wide" onClick={() => copy(codes.join('\n'))} aria-live="polite">{copied ? 'Copied' : 'Copy all'}</button>
      <button className="btn-primary lg p-wide" onClick={onDone}>I have saved them</button>
    </>
  )
}

export default function Security() {
  const { user, refresh } = useAuth()
  const [setup, setSetup] = useState(null)
  const [codes, setCodes] = useState(null)
  const [turningOff, setTurningOff] = useState(false)

  let content
  if (codes) {
    content = <RecoveryCodes codes={codes} onDone={() => { setCodes(null); setSetup(null) }} />
  } else if (user.twoFactor) {
    content = (
      <>
        <h2>Google Authenticator is on</h2>
        <p className="p-muted">We ask for a code when you log in and when you use your referral earnings.</p>
        {turningOff ? (
          <Form danger submitLabel="Turn off" onSubmit={async data => {
            await api.post('/authenticator/disable', data)
            setTurningOff(false)
            await refresh()
          }}>
            <PasswordField />
            <CodeField />
          </Form>
        ) : <button className="p-text-button" onClick={() => setTurningOff(true)}>Turn it off, or move it to a new phone</button>}
      </>
    )
  } else if (setup) {
    content = <ConfirmApp setup={setup} onEnabled={newCodes => { setCodes(newCodes); return refresh() }} />
  } else {
    content = (
      <>
        <h2>Google Authenticator is off</h2>
        <p className="p-muted">Turn it on and nobody can log in with your password alone: they also need the code on your phone. You need it to withdraw referral earnings.</p>
        <Form submitLabel="Set up Google Authenticator" onSubmit={async data => setSetup(await api.post('/authenticator/setup', data))}>
          <PasswordField />
        </Form>
      </>
    )
  }
  return (
    <>
      <div className="p-narrow p-page-title"><h1>Security</h1></div>
      <div className="p-narrow p-card">{content}</div>
    </>
  )
}

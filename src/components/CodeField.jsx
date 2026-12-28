import { useState } from 'react'

/** Asks for an authenticator code, submitted with the form as "code". Recovery codes contain letters, so they get a full keyboard. */
export default function CodeField({ recovery = true, autoFocus = false }) {
  const [useRecovery, setUseRecovery] = useState(false)
  return (
    <div className="p-field p-code">
      <label htmlFor="code">{useRecovery ? 'Recovery code' : 'Code from Google Authenticator'}</label>
      {useRecovery
        ? <input key="recovery" id="code" name="code" required autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={14} placeholder="XXXXX-XXXXX" />
        : <input key="app" id="code" name="code" required autoFocus={autoFocus} inputMode="numeric" autoComplete="one-time-code" pattern="\d{3}\s?\d{3}" title="The 6 digits shown in the app" maxLength={7} placeholder="123456" />}
      {recovery && (
        <button type="button" className="p-text-button" onClick={() => setUseRecovery(!useRecovery)}>
          {useRecovery ? 'Use the app instead' : 'Lost your phone? Use a recovery code'}
        </button>
      )}
    </div>
  )
}

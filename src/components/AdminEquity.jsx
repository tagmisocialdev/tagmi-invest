import { useState } from 'react'
import { formatEquity, formatUnits, parseUnits } from '../../shared/offering.js'
import { api } from '../lib/api.js'
import { formatDate } from '../lib/date.js'
import { useAction, useApi } from '../lib/hooks.js'
import NumberInput from './NumberInput.jsx'
import { Notice } from './Portal.jsx'

const EMPTY = { email: '', units: '', reason: '' }

function AddEquity({ available, reload }) {
  const [form, setForm] = useState(EMPTY)
  const [person, setPerson] = useState(null)
  const [added, setAdded] = useState(null)
  const change = (key, value) => { setForm(previous => ({ ...previous, [key]: value })); setAdded(null) }
  const units = parseUnits(form.units)
  const body = { ...form, units }

  const preview = useAction(async () => setPerson(await api.post('/admin/allocations/preview', body)))
  const add = useAction(async () => {
    await api.post('/admin/allocations', body)
    setAdded(`${formatUnits(units)} added for ${person.name}.`)
    setPerson(null)
    setForm(EMPTY)
    await reload()
  })

  if (person) {
    return (
      <div className="p-card p-narrow p-admin-form">
        <h2>Check before you add it</h2>
        <dl className="p-summary">
          <div><dt>Person</dt><dd>{person.name}<br /><span className="p-muted small">{person.email}</span></dd></div>
          <div><dt>Units</dt><dd>{formatUnits(units, false)}</dd></div>
          <div><dt>Equity</dt><dd>{formatEquity(units)}</dd></div>
          <div><dt>For</dt><dd>{form.reason}</dd></div>
        </dl>
        {add.error && <Notice>{add.error.message}</Notice>}
        <div className="p-earn-actions">
          <button className="btn-primary" onClick={add.run} disabled={add.busy}>{add.busy ? 'Adding…' : `Add ${formatUnits(units)}`}</button>
          <button className="btn-ghost" onClick={() => setPerson(null)} disabled={add.busy}>Go back</button>
        </div>
      </div>
    )
  }
  return (
    <div className="p-card p-narrow p-admin-form">
      <h2>Add equity</h2>
      {added && <Notice tone="info">{added}</Notice>}
      <form onSubmit={event => { event.preventDefault(); preview.run() }}>
        <div className="p-field">
          <label htmlFor="email">Their account email</label>
          <input id="email" type="email" value={form.email} onChange={event => change('email', event.target.value)} autoComplete="off" required />
          <small>They need an account on this site first.</small>
        </div>
        <div className="p-field">
          <label htmlFor="units">Units</label>
          <NumberInput id="units" value={form.units} onValueChange={value => change('units', value)} aria-describedby="units-hint" required />
          <small id="units-hint">{units ? `${formatEquity(units)} of the company. ` : ''}{formatUnits(available)} can still be allocated.</small>
        </div>
        <div className="p-field">
          <label htmlFor="reason">What is it for?</label>
          <input id="reason" value={form.reason} onChange={event => change('reason', event.target.value)} minLength={3} maxLength={200} autoComplete="off" placeholder="Marketing" required />
          <small>They see this on their dashboard.</small>
        </div>
        {preview.error && <Notice>{preview.error.message}</Notice>}
        <button className="btn-primary lg p-wide" disabled={preview.busy || !units}>{preview.busy ? 'Checking…' : 'Continue'}</button>
      </form>
    </div>
  )
}

function Allocation({ allocation: { id, holder, email, units, reason, createdAt, addedBy }, reload }) {
  const [removing, setRemoving] = useState(false)
  const { run, busy, error } = useAction(async why => {
    await api.post(`/admin/allocations/${id}/remove`, { reason: why })
    await reload()
  })
  return (
    <article className="p-card p-request">
      <div className="p-request-head">
        <h3>{formatUnits(units)}</h3>
        <p className="p-muted small">{formatEquity(units)} · {formatDate(createdAt)}</p>
      </div>
      <dl className="p-summary">
        <div><dt>Person</dt><dd>{holder}<br /><span className="p-muted small">{email}</span></dd></div>
        <div><dt>For</dt><dd>{reason}</dd></div>
        <div><dt>Added by</dt><dd>{addedBy}</dd></div>
      </dl>
      {removing ? (
        <form onSubmit={event => { event.preventDefault(); run(new FormData(event.currentTarget).get('why')) }}>
          <div className="p-field">
            <label htmlFor={`why-${id}`}>Why are you removing it?</label>
            <input id={`why-${id}`} name="why" required minLength={3} maxLength={200} autoComplete="off" autoFocus />
            <small>All {formatUnits(units)} come off {holder}’s account. Units they bought are not affected.</small>
          </div>
          {error && <Notice>{error.message}</Notice>}
          <div className="p-earn-actions">
            <button className="btn-primary" disabled={busy}>{busy ? 'Removing…' : `Remove ${formatUnits(units)}`}</button>
            <button type="button" className="btn-ghost" onClick={() => setRemoving(false)} disabled={busy}>Go back</button>
          </div>
        </form>
      ) : <button className="btn-ghost" onClick={() => setRemoving(true)}>Remove</button>}
    </article>
  )
}

function Removed({ allocations }) {
  return (
    <section>
      <h2>Removed</h2>
      <div className="p-card p-table-card">
        <table className="p-table p-labelled">
          <thead><tr><th>Date</th><th>Person</th><th className="num">Units</th><th>Reason</th></tr></thead>
          <tbody>
            {allocations.map(({ id, removedAt, holder, units, removeReason, removedBy }) => (
              <tr key={id}>
                <td data-label="Date">{formatDate(removedAt)}</td>
                <td data-label="Person"><span className="p-value">{holder}</span></td>
                <td data-label="Units" className="num">{formatUnits(units, false)}</td>
                <td data-label="Reason"><span className="p-value">{removeReason}<small>by {removedBy}</small></span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Equity for people who didn't buy it, such as marketers. */
export default function AdminEquity() {
  const { data, error, reload } = useApi('/admin/allocations')
  if (!data) {
    if (!error) return <p className="p-muted">Loading…</p>
    return <div className="p-narrow"><Notice>{error.message}</Notice><button className="btn-ghost" onClick={reload}>Try again</button></div>
  }
  const current = data.allocations.filter(({ removedAt }) => !removedAt)
  const removed = data.allocations.filter(({ removedAt }) => removedAt)
  return (
    <>
      <p className="p-muted">Give units to people who didn’t buy them, such as marketers. This doesn’t change the units on sale.</p>
      {error && <Notice>{error.message}</Notice>}
      <section><AddEquity available={data.unitsAvailable} reload={reload} /></section>
      <section>
        <h2>Allocated now{current.length > 0 && ` (${formatUnits(current.reduce((sum, { units }) => sum + units, 0))})`}</h2>
        {current.length
          ? <div className="p-certs">{current.map(allocation => <Allocation key={allocation.id} allocation={allocation} reload={reload} />)}</div>
          : <p className="p-muted">Nobody has allocated equity yet.</p>}
      </section>
      {removed.length > 0 && <Removed allocations={removed} />}
    </>
  )
}

const STEPS = ['Account', 'Review', 'Pay', 'Certificate']

/** Progress through a purchase. `current` counts from 1; pass 5 when everything is done. */
export default function Steps({ current }) {
  return (
    <ol className="steps" aria-label="Purchase progress">
      {STEPS.map((label, index) => {
        const step = index + 1
        const state = step < current ? 'done' : step === current ? 'now' : 'next'
        return (
          <li key={label} className={state} aria-current={state === 'now' ? 'step' : undefined}>
            <span className="steps-dot" aria-hidden="true">{state === 'done' ? '✓' : step}</span>{label}
            {state === 'done' && <span className="sr-only"> (done)</span>}
          </li>
        )
      })}
    </ol>
  )
}

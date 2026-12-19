const STEPS = [
  ['Choose your units', 'Pick an amount or enter your budget. You see the total and your equity before you sign up.'],
  ['Pay securely', 'Create an account and pay on Flutterwave. Your units are held for 30 minutes while you do.'],
  ['Get your certificate', 'It is issued in your name once payment is confirmed. Download it from your dashboard at any time.'],
]

export default function HowItWorks() {
  return (
    <section className="how-section">
      <h2 className="stats-heading">How it works</h2>
      <ol className="how-grid">
        {STEPS.map(([title, text], index) => (
          <li key={title}><span className="how-number" aria-hidden="true">{index + 1}</span><h3>{title}</h3><p>{text}</p></li>
        ))}
      </ol>
    </section>
  )
}

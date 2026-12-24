import Icon from '../Icon.jsx'

const BENEFITS = [
  ['pie', 'Equity ownership', 'Own part of the company, in proportion to the units you hold.'],
  ['profit', 'Profit sharing', 'Share in profits under the company distribution policy.'],
  ['certificate', 'Digital certificate', 'Receive a certificate of ownership for your stake.'],
]

export default function ValueProp() {
  return (
    <section className="section" id="about">
      <h2 className="about-heading">Creators are the new digital economy</h2>
      <p className="lead">TagMi is building the tools, and you can own part of the value.</p>
      <ul className="benefits">
        {BENEFITS.map(([icon, title, text]) => <li key={title}><Icon name={icon} /><h3>{title}</h3><p>{text}</p></li>)}
      </ul>
    </section>
  )
}

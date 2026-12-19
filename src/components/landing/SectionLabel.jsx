export default function SectionLabel({ number, centered, dark, children }) {
  return (
    <div className={`calc-section-label${centered ? ' centered' : ''}${dark ? ' dark-label' : ''}`}>
      <span className={`sec-num${dark ? ' dark-num' : ''}`}>{number}</span>
      <span className={`sec-rule${dark ? ' dark-rule' : ''}`} />
      <span className={`sec-tag${dark ? ' dark-sec-tag' : ''}`}>{children}</span>
    </div>
  )
}

import { InvestorDocLink } from '../InvestorDocument.jsx'

export default function InvestorDoc() {
  return (
    <section className="section doc-intro" id="investor-doc">
      <div>
        <h2>Read before you invest</h2>
        <p className="lead">The Investor Information Document covers the company, the offer, possible returns, the risks and how buying works.</p>
      </div>
      <InvestorDocLink className="btn-primary lg">Read the document</InvestorDocLink>
    </section>
  )
}

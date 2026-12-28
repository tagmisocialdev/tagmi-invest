import { createContext, useContext, useEffect, useRef, useState } from 'react'
import {
  COMPANY_NAME, COMPANY_NUMBER, INVESTOR_UNITS, MAX_UNITS_PER_ORDER, REFERRAL_PERCENTS, TOTAL_UNITS,
  formatEquity, formatMoney, formatUnits, priceAt, projectedCents,
} from '../../shared/offering.js'
import { useApi, useAuth } from '../lib/hooks.js'
import Icon from './Icon.jsx'

const UPDATED = '25 December 2026'
const EXAMPLES = [10, 100, 1_000, 10_000]
const usd = cents => formatMoney(cents, 'USD')
const naira = amount => formatMoney(amount * 100, 'NGN')

const OpenContext = createContext(null)

/** Opens the document over the current page, so a half-filled form or the reader's place is kept. */
export function InvestorDocLink({ className = 'link-button', onClick, children }) {
  const open = useContext(OpenContext)
  return <button type="button" className={className} aria-haspopup="dialog" onClick={() => { onClick?.(); open() }}>{children}</button>
}

const Rows = ({ rows }) => (
  <dl>
    {rows.filter(Boolean).map(([term, value, note]) => (
      <div className="doc-row" key={term}><dt>{term}</dt><dd>{value}{note && <span> {note}</span>}</dd></div>
    ))}
  </dl>
)

function Summary({ price }) {
  return (
    <>
      <p>
        TagMi is offering {formatUnits(INVESTOR_UNITS)}, which is {formatEquity(INVESTOR_UNITS)} of the company, to investors
        at {usd(price)} each. Each unit is one ordinary share, and you receive a share certificate once your payment is confirmed.
      </p>
      <p className="doc-warning"><strong>You could lose all the money you invest.</strong> Only invest what you can afford to lose.</p>
    </>
  )
}

function Company() {
  return (
    <>
      <p>
        TagMi is a SocialFi platform for creators, fans and influencers. Fans discover creators, book them directly without
        middlemen and message them, all in one place.
      </p>
      <Rows rows={[
        ['Product', 'TagMi'],
        ['Company issuing the shares', COMPANY_NAME],
        ['Registration', COMPANY_NUMBER, '(Corporate Affairs Commission, Nigeria)'],
        ['Website', <a key="site" href="https://tagmi.social" target="_blank" rel="noopener noreferrer">tagmi.social</a>],
      ]} />
    </>
  )
}

function Offer({ price }) {
  const { data } = useApi('/offering')
  const rate = data?.rates.NGN
  return (
    <Rows rows={[
      ['Whole company', formatUnits(TOTAL_UNITS), '(100%)'],
      ['Offered to investors', formatUnits(INVESTOR_UNITS), `(${formatEquity(INVESTOR_UNITS)})`],
      ['Kept by founders and team', formatUnits(TOTAL_UNITS - INVESTOR_UNITS), `(${formatEquity(TOTAL_UNITS - INVESTOR_UNITS)})`],
      data && ['Still available', formatUnits(data.unitsAvailable)],
      ['Price per unit', usd(price), rate && `(${formatMoney(price * rate, 'NGN')} at $1 = ${naira(rate)})`],
      ['Value of all units on offer', usd(INVESTOR_UNITS * price), 'at this price'],
      ['Smallest purchase', formatUnits(1), `(${formatEquity(1)} of the company)`],
      ['Largest single order', formatUnits(MAX_UNITS_PER_ORDER)],
      ['Type of share', 'Ordinary shares'],
    ]} />
  )
}

function Returns({ price }) {
  const { referralsOpen } = useAuth()
  const projected = projectedCents(price)
  return (
    <>
      <h4>Profit sharing</h4>
      <p>Investors share in profits under the company distribution policy, in proportion to the units they hold. No amount or payment date is promised, and there may be nothing to share.</p>
      <h4>Change in value</h4>
      <p>TagMi projects that a unit bought at {usd(price)} could be worth {usd(projected)} after 3 months. This is the company’s own estimate, not a promise.</p>
      <table>
        <thead><tr><th>Units</th><th>You pay</th><th>You own</th><th>If projection is met</th></tr></thead>
        <tbody>
          {EXAMPLES.map(units => (
            <tr key={units}><td>{formatUnits(units, false)}</td><td>{usd(units * price)}</td><td>{formatEquity(units)}</td><td>{usd(units * projected)}</td></tr>
          ))}
        </tbody>
      </table>
      <p>If the company fails, every amount in the last column could be $0.</p>
      {referralsOpen && (
        <>
          <h4>Referral commissions</h4>
          <p>When a buyer was invited by someone, TagMi pays commissions of {REFERRAL_PERCENTS.map(percent => `${percent}%`).join(', ')} of the purchase to up to {REFERRAL_PERCENTS.length} levels of referrers. The buyer’s price does not change. Referrers can use what they earn to buy units or withdraw it.</p>
        </>
      )}
    </>
  )
}

const List = ({ items }) => <ul>{items.map(([title, text]) => <li key={title}><strong>{title}</strong> {text}</li>)}</ul>

const Risks = () => (
  <List items={[
    ['Losing your money.', 'TagMi is a young company. If it fails, your units could be worth nothing.'],
    ['Selling may be difficult.', 'The shares are not traded on a stock exchange and this site has no resale service, so you may not be able to sell when you want to.'],
    ['Projections can be wrong.', 'The value of a unit can stay the same, fall or never reach the projection.'],
    ['Profit is not certain.', 'The company may make no profit, or keep it to grow the business.'],
    ['Your percentage can shrink.', 'If the company issues new shares later, you would own a smaller part of it.'],
    ['Exchange rates move.', 'Units are priced in US dollars. If you pay in naira, a change in the rate affects what your units are worth to you.'],
    ['Laws can change.', 'New rules on investments, tax or social platforms could affect the company or your shares.'],
  ]} />
)

const Buying = () => (
  <ol>
    <li><strong>Choose your units</strong> and create an account.</li>
    <li><strong>Check your name.</strong> It is printed on the certificate and can’t be changed after you pay.</li>
    <li><strong>Pay on Flutterwave.</strong> Your units are held for 30 minutes. TagMi never sees your card details.</li>
    <li><strong>Get your certificate.</strong> It is issued once payment is confirmed, and stays on your dashboard to download.</li>
  </ol>
)

const Questions = () => (
  <dl className="doc-questions">
    {[
      ['Can I cancel an order?', 'Yes, from your dashboard, as long as you have not paid for it.'],
      ['Can I buy more later?', 'Yes, while units are available. You pay the price on the day, and each purchase has its own certificate.'],
      ['When will I receive money?', 'There is no fixed date. It depends on the company making profits and on its distribution policy.'],
      ['Is this financial advice?', 'No. If you are unsure, speak to a licensed financial adviser before you buy.'],
      ['Who can I ask?', 'Use the WhatsApp customer care button on any page.'],
    ].map(([question, answer]) => <div key={question}><dt>{question}</dt><dd>{answer}</dd></div>)}
  </dl>
)

const SECTIONS = [
  ['summary', 'Summary', Summary],
  ['company', 'The company', Company],
  ['offer', 'The offer', Offer],
  ['returns', 'Possible returns', Returns],
  ['risks', 'Risks', Risks],
  ['buying', 'How to buy', Buying],
  ['questions', 'Questions', Questions],
]

function Document({ onClose }) {
  const dialog = useRef(null)
  const price = priceAt()
  // The browser keeps focus inside, closes it with Escape and puts it above everything else on the page.
  useEffect(() => { dialog.current.showModal() }, [])
  const close = () => dialog.current.close()

  return (
    <dialog ref={dialog} className="doc-modal light" aria-labelledby="doc-title" onClose={onClose} onClick={event => { if (event.target === dialog.current) close() }}>
      <div className="doc-frame">
        <header>
          <div>
            <h2 id="doc-title">Investor Information Document</h2>
            <p>Updated {UPDATED}</p>
          </div>
          <button type="button" className="doc-close" onClick={close} aria-label="Close"><Icon name="close" /></button>
        </header>
        <nav aria-label="Document sections">
          {SECTIONS.map(([id, title]) => (
            <button type="button" key={id} onClick={() => document.getElementById(`doc-${id}`).scrollIntoView()}>{title}</button>
          ))}
        </nav>
        <div className="doc-body" tabIndex={0} role="group" aria-labelledby="doc-title">
          {SECTIONS.map(([id, title, Section]) => <section key={id} id={`doc-${id}`}><h3>{title}</h3><Section price={price} /></section>)}
        </div>
        <footer><button type="button" className="btn-primary lg" onClick={close}>Done reading</button></footer>
      </div>
    </dialog>
  )
}

export function InvestorDocProvider({ children }) {
  const [open, setOpen] = useState(false)
  return (
    <OpenContext value={() => setOpen(true)}>
      {children}
      {open && <Document onClose={() => setOpen(false)} />}
    </OpenContext>
  )
}

import QRCode from 'qrcode'
import { Link } from 'react-router-dom'
import { useCopy } from '../../lib/hooks.js'
import SectionLabel from './SectionLabel.jsx'

const USDT_ADDRESS = '0x413C9C573d013f87f068ff1FF7E4C2A56157cc28'
const USDT_FORM_URL = 'https://forms.gle/ibKMrpMWYLBuzDve6'

function qrPath(text) {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules
  let d = ''
  data.forEach((on, i) => { if (on) d += `M${i % size} ${Math.floor(i / size)}h1v1h-1z` })
  return { size, d }
}
const USDT_QR = qrPath(USDT_ADDRESS)

export default function UsdtSection() {
  const { copied, copy } = useCopy()

  return (
    <section className="usdt-section" id="usdt">
      <SectionLabel number="06" dark>PAYMENT METHOD</SectionLabel>
      <h2 className="usdt-heading">USDT BEP20 Address</h2>
      <p className="usdt-sub">Prefer crypto? Copy the address or scan the code.</p>

      <div className="usdt-grid">
        <div className="usdt-left-card">
          <div className="tether-row">
            <div className="tether-left">
              <div className="tether-icon">T</div>
              <div>
                <div className="tether-name">Tether · USDT</div>
                <div className="tether-sub">Stablecoin deposit</div>
              </div>
            </div>
            <div className="bep20-pill">
              <span className="bep20-dot">◎</span>
              BEP20 · BNB Smart Chain
            </div>
          </div>

          <div className="deposit-label">DEPOSIT ADDRESS</div>
          <div className="usdt-addr-box">
            <span className="addr-file-icon">▣</span>
            <code className="usdt-addr">{USDT_ADDRESS}</code>
            <button className="btn-copy" onClick={() => copy(USDT_ADDRESS)}>
              {copied ? '✓ Copied' : '⧉ Copy'}
            </button>
          </div>

          <div className="usdt-warning-row">
            <span className="warn-icon">⚡</span>
            <p className="usdt-warn-text">
              Send <strong>USDT only</strong> over the <strong>BEP20 (BNB Smart Chain)</strong> network.
              Sending other assets or using another network may result in permanent loss of funds.
            </p>
          </div>
          <p className="usdt-claim">
            USDT transfers are confirmed by hand, so no certificate is issued automatically.
            After sending, <a href={USDT_FORM_URL} target="_blank" rel="noopener noreferrer">submit your details</a>.
            For an instant certificate, <Link to="/invest">pay online</Link>.
          </p>
        </div>

        <div className="usdt-right-card">
          <div className="qr-card">
            <svg className="qr-code" viewBox={`0 0 ${USDT_QR.size} ${USDT_QR.size}`} shapeRendering="crispEdges" role="img" aria-label="QR code of the USDT deposit address">
              <path d={USDT_QR.d} fill="#000" />
            </svg>
          </div>
          <p className="qr-scan-text">Scan to pay with any wallet</p>
          <p className="qr-scan-sub">BEP20 network · USDT</p>
          <div className="network-conf-row">
            <span className="nc-label"><span className="nc-icon">◉</span> Network confirmations</span>
            <span className="nc-value">~15 blocks</span>
          </div>
        </div>
      </div>
    </section>
  )
}

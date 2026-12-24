import { PDFDocument } from 'pdf-lib'
import { COMPANY_NAME, formatEquity, formatMoney, formatUnits } from '../../shared/offering.js'
import { measure, svgToPng } from './render.js'
import { escapeXml } from './template.js'

const [WIDTH, HEIGHT] = [595, 842] // A4 in points
const VALUE_X = 220
const time = timestamp => `${new Date(timestamp).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'long', timeStyle: 'short' })} (Lagos time)`

/** Breaks text to fit, cutting words too long for a line of their own. */
export function wrap(text, size, width) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
    if (measure(escapeXml(joined), size) <= width) {
      lines[lines.length - 1] = joined
      continue
    }
    if (lines.at(-1)) lines.push('')
    for (const letter of word) {
      if (measure(escapeXml(lines.at(-1) + letter), size) > width) lines.push('')
      lines[lines.length - 1] += letter
    }
  }
  return lines
}

function recordSvg({ certificate, order, agreement }) {
  const rows = [
    ['Full name', certificate.holder_name],
    ['Address', order.address],
    ['Class of shares', 'Ordinary shares'],
    ['Number of shares', `${formatUnits(certificate.units, false)} (${formatEquity(certificate.units)} of the company)`],
    ['Total consideration paid', `${formatMoney(order.amount_minor, order.currency)} ${order.currency}`],
    ['Share certificate', `No. ${certificate.number}`],
    ['Agreement accepted', time(order.created_at)],
    ['Shares issued', time(certificate.issued_at)],
    ['Payment reference', order.tx_ref],
    ['Agreement version', agreement.version],
    ['Document fingerprint (SHA-256)', agreement.sha256],
  ]
  let y = 176
  let body = ''
  for (const [label, value] of rows) {
    const labels = wrap(label, 10.5, 140)
    const values = wrap(value, 11, WIDTH - 56 - VALUE_X)
    const text = (lines, x, attributes) => lines.map((line, i) => `<text x="${x}" y="${y + i * 15}" ${attributes}>${escapeXml(line)}</text>`).join('')
    body += text(labels, 56, 'font-size="10.5" fill="#666"') + text(values, VALUE_X, 'font-size="11" fill="#111"')
    y += Math.max(labels.length, values.length) * 15 + 7
    body += `<path d="M56 ${y - 12}H${WIDTH - 56}" stroke="#ddd" stroke-width=".7"/>`
    y += 9
  }
  const note = wrap(
    'The investor named above accepted the attached Shareholders’ Agreement electronically before paying. This page records their entry in Schedule 1. Other shareholders’ details are not shown.',
    10, WIDTH - 112,
  ).map((line, i) => `<text x="56" y="${y + 14 + i * 14}" font-size="10" fill="#444">${escapeXml(line)}</text>`).join('')
  const test = certificate.is_test
    ? `<text x="${WIDTH / 2}" y="${HEIGHT - 60}" font-size="20" font-weight="700" fill="#c62020" text-anchor="middle">TEST ONLY, NOT VALID</text>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="Arimo">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#fff"/>
    <text x="56" y="82" font-size="19" font-weight="700" fill="#111">Shareholder’s record</text>
    <text x="56" y="104" font-size="11" fill="#444">Schedule 1 to the Shareholders’ Agreement</text>
    <text x="56" y="121" font-size="11" fill="#444">${escapeXml(COMPANY_NAME)}</text>
    <path d="M56 142H${WIDTH - 56}" stroke="#111"/>
    ${body}${note}${test}
  </svg>`
}

export const renderRecord = (details, width) => svgToPng(recordSvg(details), width)

/** The agreement exactly as accepted, followed by a page with this investor's own details. */
export async function renderAgreement(details) {
  const pdf = await PDFDocument.load(details.agreement.pdf)
  const image = await pdf.embedPng(renderRecord(details, 1654))
  pdf.addPage([WIDTH, HEIGHT]).drawImage(image, { x: 0, y: 0, width: WIDTH, height: HEIGHT })
  return Buffer.from(await pdf.save())
}

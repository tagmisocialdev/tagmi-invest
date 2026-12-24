import { PDFDocument } from 'pdf-lib'
import { COMPANY_NAME, COMPANY_NUMBER, formatEquity, formatMoney, formatUnits } from '../../shared/offering.js'
import { measure, svgToPng } from './render.js'
import { escapeXml } from './template.js'

const [WIDTH, HEIGHT] = [595, 842] // A4 in points
const VALUE_X = 220
const date = timestamp => new Date(timestamp).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'long' })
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

const paid = order => `${formatMoney(order.amount_minor, order.currency)} ${order.currency}`

/** The gaps in an agreement that are filled from the investor's order. Each is a form field with this name in the PDF. */
export const AGREEMENT_FIELDS = {
  investor_name: ({ certificate }) => certificate.holder_name,
  investor_address: ({ order }) => order.address,
  share_class: () => 'Ordinary',
  share_count: ({ certificate }) => formatUnits(certificate.units, false),
  amount_paid: ({ order }) => paid(order),
  accepted_on: ({ order }) => date(order.created_at),
}

/** Draws text in a box, as large as fits up to 10pt. Drawn as an image so that every Latin letter prints. */
function fieldPng(text, width, height) {
  let size = 10
  let lines = wrap(text, size, width)
  while (size > 4 && lines.length * size * 1.2 > height) lines = wrap(text, size -= 0.5, width)
  const body = lines.map((line, i) => `<text x="0" y="${size * (0.95 + i * 1.2)}">${escapeXml(line)}</text>`).join('')
  return svgToPng(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="Arimo" font-size="${size}" fill="#111">${body}</svg>`,
    Math.ceil(width * 4),
  )
}

async function fillFields(pdf, details) {
  const form = pdf.getForm()
  for (const field of form.getFields()) {
    const text = AGREEMENT_FIELDS[field.getName()](details)
    for (const widget of field.acroField.getWidgets()) {
      const { x, y, width, height } = widget.getRectangle()
      const page = pdf.findPageForAnnotationRef(pdf.context.getObjectRef(widget.dict))
      page.drawImage(await pdf.embedPng(fieldPng(text, width, height)), { x, y, width, height })
    }
    form.removeField(field)
  }
}

function recordSvg({ certificate, order, agreement }) {
  const rows = [
    ['Full name', certificate.holder_name],
    ['Address', order.address],
    ['Class of shares', 'Ordinary shares'],
    ['Number of shares', `${formatUnits(certificate.units, false)} (${formatEquity(certificate.units)} of the company)`],
    ['Total consideration paid', paid(order)],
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
    <text x="56" y="121" font-size="11" fill="#444">${escapeXml(`${COMPANY_NAME}, ${COMPANY_NUMBER}`)}</text>
    <path d="M56 142H${WIDTH - 56}" stroke="#111"/>
    ${body}${note}${test}
  </svg>`
}

export const renderRecord = (details, width) => svgToPng(recordSvg(details), width)

/** The agreement as accepted, with its gaps filled in for this investor, followed by a page recording the acceptance. */
export async function renderAgreement(details) {
  const pdf = await PDFDocument.load(details.agreement.pdf)
  await fillFields(pdf, details)
  const image = await pdf.embedPng(renderRecord(details, 1654))
  pdf.addPage([WIDTH, HEIGHT]).drawImage(image, { x: 0, y: 0, width: WIDTH, height: HEIGHT })
  return Buffer.from(await pdf.save())
}

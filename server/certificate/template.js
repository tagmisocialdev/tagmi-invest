// The TagMi share certificate, redrawn as vector art from the supplied sample.
import { COMPANY_NAME } from '../../shared/offering.js'

export const WIDTH = 720
export const HEIGHT = 438

const RED = '#fb2a22'
const DARK = '#8f1d1d'

export const escapeXml = text => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const n = value => value.toFixed(2)

function wavyLines() {
  let green = ''
  let pink = ''
  for (let i = 0; i < 190; i++) {
    const x0 = -20 + i * 4
    let d = ''
    for (let y = 20; y <= 425; y += 15) {
      const lean = (360 - x0) / 360
      const x = x0 + lean * (y - 220) * 0.16 + 4 * Math.sin(y / 48 + x0 / 90)
      d += `${d ? 'L' : 'M'}${n(x)} ${y}`
    }
    if (i % 3) green += d
    else pink += d
  }
  return `<g fill="none" stroke-width=".55"><path d="${green}" stroke="#dbe8e2"/><path d="${pink}" stroke="#f3dfe0"/></g>`
}

function rosette(cx, cy, r) {
  let d = ''
  for (let i = 0; i <= 900; i++) {
    const t = (i / 900) * Math.PI * 2 * 11
    const radius = r * (0.66 + 0.34 * Math.cos((t * 24) / 11))
    d += `${d ? 'L' : 'M'}${n(cx + radius * Math.cos(t))} ${n(cy + radius * Math.sin(t))}`
  }
  return `<path d="${d}"/>`
}

function border() {
  let out = ''
  const ring = (x, y) => `<path d="M${n(x)} ${n(y)}h5.6v5.6h-5.6z" fill="#fff" stroke="${DARK}" stroke-width=".9"/><path d="M${n(x + 1.9)} ${n(y + 1.9)}h1.8v1.8h-1.8z" fill="#d13a35"/>`
  const dots = (x, y) => `<path d="M${n(x)} ${n(y)}h2.3v2.3h-2.3zm3.1 0h2.3v2.3h-2.3zm0 3.1h2.3v2.3h-2.3zm-3.1 0h2.3v2.3h-2.3z" fill="${DARK}"/>`
  const [left, right, top, bottom] = [17.5, 697.5, 19.5, 414.5]
  const across = (right - left) / 100
  const down = (bottom - top) / 58
  for (let i = 0; i <= 100; i++) {
    for (const y of [top, bottom]) out += (i % 2 ? dots : ring)(left + i * across, y)
  }
  for (let i = 1; i < 58; i++) {
    for (const x of [left, right]) out += (i % 2 ? dots : ring)(x, top + i * down)
  }
  return out
}

/** A tapering rule with a bead at its outer end; flip mirrors it. */
function rule(x, y, flip) {
  return `<g transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}">
    <path d="M12 -.5H84V1H12z" fill="url(#rule)"/>
    <ellipse cx="4" rx="3" ry="2" fill="#fbd5d3" stroke="#d9534f" stroke-width="1"/>
    <path d="M7 0h3" stroke="#d9534f" stroke-width=".7"/>
    <path d="M12.5 -1.7l1.8 1.7-1.8 1.7-1.8-1.7z" fill="#c8403c"/>
    <path d="M86 -1.9q4.4 .2 4.4 1.9t-4.4 1.9q1.6-1.9 0-3.8z" fill="#b5413e"/>
  </g>`
}

function flourish() {
  const half = `<path d="M11 -3.2q4 3.2 0 6.4M13 3.5c8 2 10-5 14-5s4 4 0 4M17 2.5c5-1 5-6 11-5.500M30 2.500c6 1 7-4 10-4s3 3 0 3M42 1.800c5 1 6-3 8.500-3s2.500 2.400 0 2.400M53 1c4 .6 5-2 7-2s1.500 1.700 0 1.700M62 0h3M67 0h2.500M72 0h2M76 0h1.500M80 0h1.200M84 0h1"/>`
  return `<g transform="translate(360 288)" fill="none" stroke="#a8625f" stroke-width=".7" stroke-linecap="round">
    <ellipse rx="10" ry="3.800"/>${half}<g transform="scale(-1 1)">${half}</g></g>`
}

function starburst() {
  const points = Array.from({ length: 72 }, (_, i) => {
    const angle = ((i + 0.5) * Math.PI) / 36 + Math.PI / 72
    const r = i % 2 ? 59.5 : 53.5
    return `${n(628 + r * Math.cos(angle))},${n(350 + r * Math.sin(angle))}`
  })
  return `<polygon points="${points.join(' ')}" fill="${RED}"/>
    <g font-family="Manrope" font-weight="500" font-size="5" fill="#ffd9d6" text-anchor="middle">
      <text letter-spacing="1.15"><textPath href="#arcTop" startOffset="50%">TAGMI VERIFIED SHAREHOLDER</textPath></text>
      <text letter-spacing="1.15"><textPath href="#arcBottom" startOffset="50%">${escapeXml(COMPANY_NAME.toUpperCase())}</textPath></text>
    </g>`
}

const WAX = 'M308 444C310 431 317 428 319 416C321 402 328 394 337 393C350 393 356 387 367 387.500C380 388 389 398 389.500 411C390 424 396 430 399 444Z'

function waxSeal() {
  return `<path d="${WAX}" fill="url(#wax)"/>
    <path d="M324 414C326 400 333 397.500 341 397C352 396 358 391.500 367 392C377 392.500 383 400 384.500 409" fill="none" stroke="#e58c8a" stroke-width="2.200" stroke-linecap="round" opacity=".55" filter="url(#soft)"/>
    <circle cx="357" cy="431" r="30.500" fill="#7c1417" opacity=".55" filter="url(#soft)"/>
    <circle cx="357" cy="432.500" r="28.500" fill="url(#waxFace)"/>
    <path d="M330 424A28.500 28.500 0 0 1 384 424" fill="none" stroke="#c65a58" stroke-width=".8" opacity=".6"/>`
}

function logo() {
  return `<g fill="none" stroke="${RED}" stroke-width="3.300" stroke-linejoin="round">
      <path d="M56 373.200H47.500Q38.500 373.200 38.500 363.500V355Q38.500 346.300 47.500 346.300T56.500 355V361.500Q56.500 366.800 51.500 366.800H47.200Q44 366.800 44.700 363.800L48.800 353.500M43.600 359.300L52 355.800"/>
    </g>
    <text x="58.500" y="372.400" font-family="Arimo" font-weight="700" font-size="36" letter-spacing="-2.900" fill="${RED}">agmi</text>`
}

function issueDate(timestamp) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos' }).format(timestamp)
}

/** measure(escapedText, fontSize) returns a width, so that long names shrink to fit their line. */
export function certificateSvg({ number, holder_name: holderName, units, issued_at: issuedAt, is_test: isTest }, measure) {
  const field = (text, x, y, size, maxWidth) => {
    const safe = escapeXml(text)
    const fitted = Math.min(size, (size * maxWidth) / Math.max(1, measure(safe, size)))
    return `<text x="${x}" y="${y}" font-family="Arimo" font-size="${n(fitted)}" fill="#111" text-anchor="middle">${safe}</text>`
  }
  const serif = 'font-family="Newsreader" fill="#15151a"'
  const sans = 'font-family="Manrope" font-weight="500" fill="#15151a" text-anchor="middle"'
  const label = 'font-family="Manrope" font-weight="500" font-size="7" fill="#e5483f"'

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
  <defs>
    <linearGradient id="rule"><stop offset="0" stop-color="#f3b3b0"/><stop offset=".45" stop-color="#e2504b"/><stop offset="1" stop-color="#7a1414"/></linearGradient>
    <linearGradient id="wax" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#a82a2c"/><stop offset=".5" stop-color="#8c1b1f"/><stop offset="1" stop-color="#6b1114"/></linearGradient>
    <linearGradient id="waxFace" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stop-color="#8c1f22"/><stop offset="1" stop-color="#a93033"/></linearGradient>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.200"/></filter>
    <clipPath id="panel"><path d="M23 25H698V415H23z"/></clipPath>
    <path id="arcTop" d="M591 350A37 37 0 0 1 665 350"/>
    <path id="arcBottom" d="M587.500 350A40.500 40.500 0 0 0 668.500 350"/>
  </defs>
  <path d="M0 0H${WIDTH}V${HEIGHT}H0z" fill="#ffe9e9"/>
  <g fill="none" stroke="#f9cfcf" stroke-width=".4">
    ${[0, 120, 240, 360, 480, 600, 720].map(x => rosette(x, 0, 60) + rosette(x, HEIGHT, 60)).join('')}
    ${[110, 219, 328].map(y => rosette(0, y, 60) + rosette(WIDTH, y, 60)).join('')}
  </g>
  <path d="M17 19H703.500V420.500H17z" fill="#fff"/>
  <g clip-path="url(#panel)">${wavyLines()}</g>
  ${border()}

  <text x="37" y="43.500" ${label}>Certificate No:</text>
  <path d="M87 44.500H134" stroke="#c98a88" stroke-width=".8"/>
  ${field(String(number), 110.5, 42.5, 13, 44)}
  <text x="623" y="43.500" ${label} text-anchor="end">Issue Date:</text>
  <path d="M625 44.500H687" stroke="#c98a88" stroke-width=".8"/>
  ${field(issueDate(issuedAt), 659, 39.5, 9, 58)}
  <text x="624" y="55" ${label} text-anchor="end">Blockchain Ref:</text>
  <path d="M625 56H687" stroke="#e5483f" stroke-width=".6"/>

  <text x="360" y="96" ${serif} font-size="38" letter-spacing="-.5" text-anchor="middle">Tagmi share certificate</text>
  ${rule(183, 129)}${rule(541, 128.5, true)}
  <text x="361" y="133" ${sans} font-size="10.300" letter-spacing="-.15">THIS IS TO CERTIFY THAT</text>
  ${field(holderName, 361, 182, 22, 352)}
  <path d="M178 190.500H542" stroke="${DARK}" stroke-width="1.200"/>

  ${rule(183, 228.5)}${rule(541, 228, true)}
  <text x="361" y="232" ${sans} font-size="10.300" letter-spacing="-.15">IS THE REGISTERED OWNER OF</text>
  ${field(units.toLocaleString('en-US'), 268, 271, 22, 125)}
  <path d="M201 275H335" stroke="#333" stroke-width="1"/>
  <text x="335" y="273.500" ${serif} font-size="21.500" letter-spacing="-.3">ORDINARY SHARES</text>
  ${flourish()}
  <text x="360" y="313" ${serif} font-size="13.200" letter-spacing="-.2" text-anchor="middle">IN ${escapeXml(COMPANY_NAME.toUpperCase())}</text>
  <text x="360" y="343.500" ${sans} font-size="10.500">With all the rights and privileges pertaining thereto.</text>

  ${logo()}${starburst()}${waxSeal()}
  ${isTest ? `<text transform="translate(360 235) rotate(-24)" font-family="Arimo" font-weight="700" font-size="62" fill="#111" fill-opacity=".16" text-anchor="middle">TEST · NOT VALID</text>` : ''}
</svg>`
}

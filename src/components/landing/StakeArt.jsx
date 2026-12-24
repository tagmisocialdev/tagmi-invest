import { INVESTOR_UNITS, equityPercent } from '../../../shared/offering.js'

// Each slab is a rounded square seen from above at an angle. These are its half-width and height once turned.
const SIDE = 232
const CORNER = 30
const HALF_WIDTH = (SIDE / 2 - CORNER) * Math.SQRT2 + CORNER
const STACK_HEIGHT = 120

function Slab({ id, y, height, top, side }) {
  const turned = 'scale(1 .58) rotate(45)'
  return (
    <g transform={`translate(200 ${y})`}>
      <clipPath id={id}>
        <rect x={-SIDE / 2} y={-SIDE / 2} width={SIDE} height={SIDE} rx={CORNER} transform={`translate(0 ${height}) ${turned}`} />
        <rect x={-HALF_WIDTH} width={2 * HALF_WIDTH} height={height} />
      </clipPath>
      <rect x={-HALF_WIDTH} width={2 * HALF_WIDTH} height={height + HALF_WIDTH} fill={side} clipPath={`url(#${id})`} />
      <rect x={-SIDE / 2} y={-SIDE / 2} width={SIDE} height={SIDE} rx={CORNER} fill={top} transform={turned} />
    </g>
  )
}

/** The company as a block, with the investors' slice lifted off it. Thicknesses are in proportion. */
export default function StakeArt() {
  const investors = (STACK_HEIGHT * equityPercent(INVESTOR_UNITS)) / 100
  return (
    <svg viewBox="20 0 360 400" role="img" aria-label={`${equityPercent(INVESTOR_UNITS)}% of the company is open to investors`}>
      <defs>
        <linearGradient id="stake-side"><stop stopColor="#4c1d95" /><stop offset=".48" stopColor="#5b21b6" /><stop offset=".52" stopColor="#7c3aed" /><stop offset="1" stopColor="#8b4df5" /></linearGradient>
      </defs>
      <Slab id="stake-company" y={185} height={STACK_HEIGHT - investors} top="#1b1329" side="url(#stake-side)" />
      <g className="stake-investors"><Slab id="stake-slice" y={104} height={investors} top="#c8ff00" side="#7fa300" /></g>
    </svg>
  )
}

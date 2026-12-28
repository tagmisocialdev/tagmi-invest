import { createHmac } from 'node:crypto'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const STEP_MS = 30_000

export const currentStep = () => Math.floor(Date.now() / STEP_MS)

/** The way authenticator apps expect a key to be written (RFC 4648, no padding). */
export function toBase32(bytes) {
  const bits = Array.from(bytes, byte => byte.toString(2).padStart(8, '0')).join('')
  return bits.match(/.{1,5}/g).map(group => ALPHABET[parseInt(group.padEnd(5, '0'), 2)]).join('')
}

function fromBase32(text) {
  const bits = Array.from(text, letter => ALPHABET.indexOf(letter).toString(2).padStart(5, '0')).join('')
  return Buffer.from(bits.match(/.{8}/g).map(byte => parseInt(byte, 2)))
}

/** The 6-digit code Google Authenticator shows for this key during this 30-second step (RFC 6238). */
export function totpCode(secret, step) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const hash = createHmac('sha1', fromBase32(secret)).update(counter).digest()
  const offset = hash.at(-1) & 15
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

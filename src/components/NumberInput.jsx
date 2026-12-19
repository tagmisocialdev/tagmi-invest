import { caretAfter, formatTyped } from '../lib/number.js'

/** A text box that adds thousands separators while you type, without moving the caret. */
export default function NumberInput({ value, onValueChange, decimals = 0, ...props }) {
  const handleChange = event => {
    const input = event.target
    const next = formatTyped(input.value, decimals)
    const before = input.value.slice(0, input.selectionStart).replace(/[^\d.]/g, '').length
    // Writing to the box before React re-renders is what keeps the caret in place.
    input.value = next ?? value
    const caret = caretAfter(input.value, before)
    input.setSelectionRange(caret, caret)
    if (next !== null) onValueChange(next)
  }
  return (
    <input
      {...props} type="text" autoComplete="off" inputMode={decimals ? 'decimal' : 'numeric'}
      value={value} onChange={handleChange}
    />
  )
}

// A leading =, +, - or @ would run as a formula when opened in a spreadsheet.
const cell = value => `"${String(value ?? '').replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`

export function printCsv(rows) {
  if (!rows.length) console.error('Nothing to show.')
  else console.log([Object.keys(rows[0]), ...rows.map(Object.values)].map(row => row.map(cell).join(',')).join('\n'))
}

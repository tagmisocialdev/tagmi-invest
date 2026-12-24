// Manages the Shareholders' Agreement investors accept at checkout. Prints the versions when run without a command.
import { readFile } from 'node:fs/promises'
import { createAgreements } from './agreements.js'
import { loadConfig } from './config.js'
import { openDatabase } from './db.js'

const [command, ...args] = process.argv.slice(2)
const db = await openDatabase(loadConfig().database)
const agreements = createAgreements(db)
try {
  if (command === 'add' && args.length === 2) {
    const fields = await agreements.add(args[1], await readFile(args[0]))
    console.log(fields.length ? `Filled in for each investor: ${fields.join(', ')}` : 'This PDF has no fields to fill in. Investors get their details on the last page only.')
  }
  else if (command === 'on' && args.length === 1) await agreements.activate(args[0])
  else if (command === 'off' && !args.length) await agreements.activate(null)
  else if (command) throw new Error('Use: add FILE.pdf VERSION, on VERSION, off, or nothing to list the versions.')
  const versions = await agreements.list()
  if (!versions.length) console.log('No agreement has been added. Checkout does not ask for one.')
  for (const { version, active, bytes, added_at: addedAt } of versions) {
    console.log(`${active ? 'ON ' : 'off'}  ${version}  ${Math.ceil(bytes / 1024)} KB  added ${new Date(addedAt).toISOString().slice(0, 10)}`)
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
await db.close()

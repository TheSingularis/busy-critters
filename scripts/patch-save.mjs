/** Writes what was changed in .upstream back to patches/, one patch for each file. */
import { rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { git, patches, PATCHES } from './lib.mjs'

git('reset', '-q')
const changed = git('diff', '--name-only').split('\n').filter(Boolean)
let marks = ''
try {
  marks = git('grep', '-lE', '^(<{7}|>{7}) ', '--', 'hooks')
} catch {
  // It found none.
}
if (marks !== '') throw new Error(`There are still conflict marks in ${marks}`)
for (const name of patches()) rmSync(join(PATCHES, name))
for (const file of changed) writeFileSync(join(PATCHES, `${basename(file)}.patch`), `${git('diff', '--', file)}\n`)
console.log(`Saved ${changed.length} patches: ${changed.join(', ')}`)

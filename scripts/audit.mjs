/** Lists the places where upstream draws the character by hand, and says which of them nobody has looked at yet. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, UP } from './lib.mjs'

const KEPT = join(ROOT, 'reviewed.json')
const found = () =>
  readdirSync(join(UP, 'hooks')).filter(name => name.endsWith('.ts') && name !== 'pixels.ts').sort().flatMap(name =>
    readFileSync(join(UP, 'hooks', name), 'utf8').split('\n').map(line => line.trim()).filter(line => /\b(CLAY|HAND)\b/.test(line) && !/^(import|export \{)/.test(line)).map(line => `${name}: ${line}`))
export const accept = () => writeFileSync(KEPT, `${JSON.stringify([...new Set(found())], null, 2)}\n`)
export const unseen = () => {
  const seen = new Set(existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, 'utf8')) : [])
  return found().filter(line => !seen.has(line))
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--accept')) accept()
  const left = unseen()
  console.log(left.length === 0 ? 'Every hand-drawn part has been reviewed.' : `Look at these in dist-dev/gallery.html, then run "npm run reviewed":\n${left.join('\n')}`)
}

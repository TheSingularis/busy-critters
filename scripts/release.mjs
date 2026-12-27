/**
 * Takes what is new in a version from CHANGELOG.md, for the GitHub release and for Mozilla: `node scripts/release.mjs`.
 * It stops if the changelog has nothing about the version. `npm version` runs it first, so that such a version gets no tag.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, VERSION } from './lib.mjs'

export const notes = (changelog, version) => {
  const section = changelog.split(/^## /m).slice(1).find(part => part.split('\n', 1)[0].trim() === version)
  const text = section?.slice(section.indexOf('\n') + 1).trim()
  if (!section?.includes('\n') || !text) throw new Error(`CHANGELOG.md says nothing about ${version}. Add "## ${version}" with what is new, and commit it.`)
  return text
}
/** What Mozilla is told with an update. Only desktop Firefox: nobody has tried the extension on Android. */
export const mozilla = text => ({ version: { release_notes: { 'en-US': text }, compatibility: ['firefox'] } })

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = process.env.npm_new_version || VERSION
  const text = notes(readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8'), version)
  const out = join(ROOT, 'artifacts')
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'notes.md'), `${text}\n`)
  writeFileSync(join(out, 'mozilla.json'), `${JSON.stringify(mozilla(text), null, 2)}\n`)
  console.log(`What is new in ${version}:\n\n${text}`)
}

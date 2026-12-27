import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const UP = join(ROOT, '.upstream')
export const PATCHES = join(ROOT, 'patches')
export const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version
const LOCK = join(ROOT, 'upstream.json')
export const lock = () => JSON.parse(readFileSync(LOCK, 'utf8'))
export const saveLock = value => writeFileSync(LOCK, `${JSON.stringify(value, null, 2)}\n`)
export const git = (...args) => execFileSync('git', ['-C', UP, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
export const patches = () => readdirSync(PATCHES).filter(name => name.endsWith('.patch')).sort()

export const fetchUpstream = () => {
  const { repo } = lock()
  if (!existsSync(join(UP, '.git'))) execFileSync('git', ['clone', '-q', repo, UP], { stdio: 'inherit' })
  else git('fetch', '-q', 'origin')
}
/** Upstream at a commit with our patches on it. Throws with the names of the patches that no longer fit. */
export const prepare = commit => {
  if (!existsSync(join(UP, '.git'))) fetchUpstream()
  try {
    git('cat-file', '-e', `${commit}^{commit}`)
  } catch {
    git('fetch', '-q', 'origin')
  }
  git('reset', '-q', '--hard')
  git('checkout', '-q', '--detach', commit)
  const bad = patches().filter(name => {
    try {
      git('apply', '--3way', join(PATCHES, name))
      return false
    } catch {
      return true
    }
  })
  if (bad.length > 0) throw Object.assign(new Error(`These patches no longer fit upstream ${commit.slice(0, 7)}: ${bad.join(', ')}`), { bad })
  git('reset', '-q')
}

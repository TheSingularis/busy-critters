/** Moves to a newer upstream: `npm run update`, or `npm run update -- <commit or tag>`. Nothing is kept unless it all works. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { unseen } from './audit.mjs'
import { fetchUpstream, git, lock, prepare, ROOT, saveLock } from './lib.mjs'

const before = lock()
fetchUpstream()
const target = git('rev-parse', `${process.argv[2] ?? 'origin/HEAD'}^{commit}`)
if (target === before.commit) {
  console.log(`Already at ${target.slice(0, 7)}.`)
  process.exit()
}
console.log(git('log', '--oneline', '--no-decorate', `${before.commit}..${target}`) || `Going back to ${target.slice(0, 7)}.`)
try {
  prepare(target)
} catch (error) {
  console.error(`\n${error.message}\nupstream.json is unchanged. The conflicts are marked in .upstream/hooks. To carry on:
  1. Fix the marked lines.
  2. Run: npm run patch:save
  3. Run: npm run update${process.argv[2] ? ` -- ${process.argv[2]}` : ''}`)
  process.exit(1)
}
saveLock({ ...before, commit: target })
try {
  // Without the test of this very script, which would start all over again.
  execFileSync('npm', ['test'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, IS_UPDATING: '1' } })
  execFileSync('npm', ['run', '-s', 'sprites'], { cwd: ROOT, stdio: 'inherit' })
} catch {
  saveLock(before)
  execFileSync('npm', ['run', '-s', 'build'], { cwd: ROOT, stdio: 'inherit' })
  console.error('\nThe new version did not pass, so upstream.json is unchanged.')
  process.exit(1)
}
console.log(`\nMoved from ${before.commit.slice(0, 7)} to ${target.slice(0, 7)}.`)
const left = unseen()
if (left.length > 0) console.log(`\nUpstream draws these by hand. Look at them in ${join('dist-dev', 'gallery.html')}, then run "npm run reviewed":\n${left.join('\n')}`)

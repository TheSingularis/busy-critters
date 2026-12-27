/** Moves a copy of this project to pretend newer versions of upstream: one that adds something, and one that clashes. */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { ROOT, UP } from '../../scripts/lib.mjs'

const skip = process.env.IS_UPDATING ? 'this is the update itself' : existsSync(join(UP, '.git')) ? false : 'upstream has no history here'
test('updating from upstream', { skip, timeout: 240_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'busy-critters-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const [theirs, ours] = [join(dir, 'upstream'), join(dir, 'project')]
  const git = (...args) => execFileSync('git', ['-C', theirs, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const lock = JSON.parse(readFileSync(join(ROOT, 'upstream.json'), 'utf8'))
  execFileSync('git', ['clone', '-q', UP, theirs], { stdio: 'ignore' })
  git('checkout', '-q', '-B', 'main', lock.commit)
  cpSync(ROOT, ours, { recursive: true, filter: path => !['node_modules', '.git', '.upstream', 'dist', 'dist-dev', 'artifacts'].includes(basename(path)) })
  symlinkSync(join(ROOT, 'node_modules'), join(ours, 'node_modules'))
  writeFileSync(join(ours, 'upstream.json'), JSON.stringify({ ...lock, repo: theirs }))
  const commit = (file, change) => {
    const path = join(theirs, 'hooks', file)
    const [before, after] = [readFileSync(path, 'utf8'), change(readFileSync(path, 'utf8'))]
    assert.notEqual(after, before, 'upstream has changed, so this test needs another place to change')
    writeFileSync(path, after)
    git('commit', '-qam', 'change')
    return git('rev-parse', 'HEAD')
  }
  const run = (...args) => spawnSync('npm', ['run', '-s', ...args], { cwd: ours, encoding: 'utf8', env: { ...process.env, NODE_TEST_CONTEXT: undefined } })
  const at = () => JSON.parse(readFileSync(join(ours, 'upstream.json'), 'utf8')).commit

  await t.test('something new comes along by itself', () => {
    const next = commit('idles.ts', text => text.replace(/(export const IDLES[^\n]*\n)/, "$1  { name: 'Brand new idle', lasts: 20, draw: t => { him({ ex: t % 2 }); r(44, 40, 3, 3, CLAY) } },\n"))
    const { status, stdout, stderr } = run('update')
    assert.equal(status, 0, stdout + stderr)
    assert.equal(at(), next)
    assert.match(readFileSync(join(ours, 'dist/firefox/content.js'), 'utf8'), /Brand new idle/)
    assert.match(stdout, /Look at them[\s\S]*Brand new idle/)
  })
  await t.test('a clash changes nothing, and says what to do', () => {
    const before = at()
    commit('clicks.ts', text => text.replace('body === undefined || turn === 0', 'body === undefined || turn <= 0'))
    const { status, stderr } = run('update')
    assert.equal(status, 1)
    assert.match(stderr, /no longer fit[^\n]*clicks\.ts\.patch/)
    assert.equal(at(), before)
    assert.match(run('patch:save').stderr, /still conflict marks/)
  })
  await t.test('once it is put right, it goes on', () => {
    const path = join(ours, '.upstream/hooks/clicks.ts')
    writeFileSync(path, readFileSync(path, 'utf8').replace(/<{7}[^\n]*\n[\s\S]*?={7}\n([\s\S]*?)>{7}[^\n]*\n/g, '$1'))
    assert.equal(run('patch:save').status, 0)
    const { status, stdout, stderr } = run('update')
    assert.equal(status, 0, stdout + stderr)
    assert.equal(at(), git('rev-parse', 'HEAD'))
  })
})

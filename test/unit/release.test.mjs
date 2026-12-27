import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { ROOT, VERSION } from '../../scripts/lib.mjs'
import { mozilla, notes } from '../../scripts/release.mjs'

const LOG = '# Changelog\n\n## 1.10.0\n\n- Ten\n\n## 1.1.0\n\n- One\n- Two\n\n## 1.0.0\n'
describe('what is new', () => {
  test('is the part about that version only', () => {
    assert.equal(notes(LOG, '1.1.0'), '- One\n- Two')
    assert.equal(notes(LOG, '1.10.0'), '- Ten')
  })
  test('has to be there', () => {
    for (const version of ['1.0.0', '1.1', '2.0.0']) assert.throws(() => notes(LOG, version), /says nothing about/, version)
  })
  test('is there for this version', () => assert.notEqual(notes(readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8'), VERSION), ''))
  test('goes to Mozilla, for desktop Firefox', () => assert.deepEqual(mozilla('- One'), { version: { release_notes: { 'en-US': '- One' }, compatibility: ['firefox'] } }))
})

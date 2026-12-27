import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ARRIVALS, frame, IDLES } from '../dist-dev/testing.mjs'

/** Upstream's own character colours. If one shows up, something was drawn that the skin does not cover. */
const THEIRS = new Set(['#d97757', '#bf5f3e'])
const ALONE = { helpers: [], room: 0 }
const check = (name, parts) => {
  for (const part of parts) {
    assert.ok(part.slice(0, 4).every(Number.isFinite), `${name}: ${part}`)
    assert.ok(!THEIRS.has(part[4].toLowerCase()), `${name} draws upstream's character`)
  }
  return parts
}

test('every scene at every computer draws the owl', () => {
  for (const scene of ['ponder', 'think', 'pause', 'lost', 'spent', 'compact', 'done', 'sleep', 'idle', 'command', 'reply', 'code', 'read', 'web', 'team', 'stuck'])
    for (let computer = 0; computer < 5; computer++) for (let t = 0; t < 250; t += 3) assert.ok(check(scene, frame(scene, t, computer, { act: 'code', t })).length > 0)
})
test('helpers are owls too, also when their work fails', () => {
  for (let t = 0; t < 60; t++) for (const room of [0, 2]) check('team', frame('team', t, 0, { act: 'team', t }, { helpers: [{ id: 0, place: 0, age: t }, { id: 1, place: 1, age: t, cut: 'failed', leaving: t % 22 }], room }))
})
test('every idle and arrival', () => {
  IDLES.forEach(({ name, lasts }, which) => {
    for (let t = 0; t < lasts; t++) check(name, frame('idle', t, 0, undefined, ALONE, 0, { which, t }))
  })
  ARRIVALS.forEach(({ name, lasts }, which) => {
    for (let t = 0; t <= lasts; t++) check(name, frame('idle', 0, 0, undefined, ALONE, 0, undefined, false, { arriving: { which, t } }))
  })
})
test('his tufts are out of sight before he pops up', () => {
  const which = ARRIVALS.findIndex(({ name }) => name === 'Pops up and waves')
  assert.deepEqual(frame('idle', 0, 0, undefined, ALONE, 0, undefined, false, { arriving: { which, t: 0 } }), [])
})

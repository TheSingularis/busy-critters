import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { become, begin, betweenOf, CHARACTERS, crewIn, DEFAULT, frame, HEIGHT, lookFrom, move, OUTFITS, PIECES, surprise, tick, WARDROBE } from '../../dist-dev/testing.mjs'

const SLOTS = ['hat', 'clothes', 'accessory']
const IDLE = { act: 'idle', computer: 0, helpers: [] }

describe('outfits', () => {
  test('everything in them is there to pick by itself too', () => {
    for (const { name, look } of OUTFITS) {
      assert.deepEqual(lookFrom(look), look, name)
      for (const slot of SLOTS) if (look[slot] !== undefined) assert.ok(PIECES[slot].some(({ id }) => id === look[slot]), `${name}: ${look[slot]}`)
    }
    assert.equal(new Set(OUTFITS.map(({ name }) => name)).size, OUTFITS.length)
  })
  test('there are as many pieces as people are told, each with a name of its own', () => {
    assert.deepEqual(SLOTS.map(slot => PIECES[slot].length), [45, 38, 27])
    for (const slot of SLOTS) assert.equal(new Set(PIECES[slot].map(({ name }) => name)).size, PIECES[slot].length)
  })
  test('only what there is to wear is taken from what was kept', () => {
    for (const kept of [undefined, null, 7, 'suit', [], { hat: 'nothing-like-it' }, { hat: 'constructor' }, { him: { hat: 'top' } }]) assert.deepEqual(lookFrom(kept), {}, JSON.stringify(kept))
    assert.deepEqual(lookFrom({ hat: 'top', clothes: 5, shoes: 'red' }), { hat: 'top' })
  })
  test('the helpers wear the same', () => {
    const { him, minis } = crewIn({ hat: 'top' })
    assert.deepEqual([him, ...minis], Array(6).fill({ hat: 'top' }))
  })
  test('a surprise is never what is on already, and always fits', () => {
    let look = {}
    for (let i = 0; i < 300; i++) {
      const next = surprise(look)
      assert.notDeepEqual(next, look)
      assert.deepEqual(lookFrom(next), next)
      assert.ok(next.hat && next.clothes)
      look = next
    }
  })
  test('he goes down to change, and comes up in it', () => {
    const live = begin(IDLE, crewIn({}))
    live.wants = crewIn(OUTFITS[0].look)
    const seen = []
    for (let i = 0; i < 200; i++) {
      if (i % 6 === 0) tick(live, false)
      move(live, 0, false)
      seen.push(betweenOf(live).outfit?.hat)
    }
    assert.deepEqual([seen[0], seen.at(-1)], [undefined, 'chef'])
  })
  // Each hat with all clothes, with an accessory that differs each time, on one after the other.
  test('any hat goes with any clothes, and nobody is cut off', () => {
    const crew = { helpers: [], room: 0 }
    let i = 0
    for (const hat of Object.keys(WARDROBE.hat)) for (const clothes of Object.keys(WARDROBE.clothes)) {
      const { id } = CHARACTERS[i % CHARACTERS.length]
      const outfit = { hat, clothes, accessory: PIECES.accessory[i++ % PIECES.accessory.length].id }
      become(id)
      for (const parts of [frame('idle', 5, 0, undefined, crew, 0, undefined, false, { outfit }), frame('code', 9, i % 5, { act: 'code', t: 9 }, crew, 0, undefined, false, { outfit })])
        for (const [, y, w, h] of parts) assert.ok(w > 0 && h > 0 && y >= 0 && y + h <= HEIGHT, `${id} ${JSON.stringify(outfit)}`)
    }
    become(DEFAULT)
  })
})

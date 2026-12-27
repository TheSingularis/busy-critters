import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { ANIMATIONS, ARRIVALS, become, CHARACTERS, current, DEFAULT, frame, HEIGHT, inkOf } from '../../dist-dev/testing.mjs'

/** Upstream's own character colours. If one shows up, something was drawn that the skin does not cover. */
const THEIRS = new Set(['#d97757', '#bf5f3e'])
const ALONE = { helpers: [], room: 0 }

describe('characters', () => {
  test('there are nine, each with a name of its own', () => {
    assert.equal(CHARACTERS.length, 9)
    for (const key of ['id', 'name']) assert.equal(new Set(CHARACTERS.map(one => one[key])).size, 9)
  })
  test('the ids stay as they are, since people have them saved', () => {
    assert.deepEqual(CHARACTERS.map(({ id }) => id), ['tabby', 'black', 'ginger', 'siamese', 'calico', 'dog', 'penguin', 'rabbit', 'owl'])
  })
  test('nobody of that name is the first one', () => {
    for (const id of [undefined, null, 'unicorn', 7, {}]) assert.equal(become(id).id, DEFAULT)
  })
  test('they all look different', () => {
    const looks = CHARACTERS.map(({ id }) => {
      become(id)
      return JSON.stringify(frame('idle', 0, 0).map(([x, y, w, h, color]) => [x, y, w, h, inkOf(color)]))
    })
    assert.equal(new Set(looks).size, 9)
  })
})
for (const { id, name } of CHARACTERS) describe(name, () => {
  test('every moment of every animation is sound', () => {
    become(id)
    for (const { name: what, lasts, width, draw } of ANIMATIONS) for (let t = 0; t < Math.max(30, lasts); t++) for (const part of draw(t)) {
      const [x, y, w, h, color] = part
      assert.ok(part.slice(0, 4).every(Number.isFinite) && w > 0 && h > 0, `${what} at ${t}: ${part}`)
      assert.ok(y >= 0 && y + h <= HEIGHT, `${what} at ${t} is outside the picture: ${part}`)
      assert.ok(x < width, `${what} at ${t} is beside the picture: ${part}`)
      assert.match(inkOf(color), /^#[0-9a-f]{6}$/i, `${what}: ${color}`)
      assert.ok(!THEIRS.has(inkOf(color).toLowerCase()), `${what} draws upstream's character`)
    }
  })
  test('helpers are the same animal, with room beside and without', () => {
    become(id)
    const { body } = current()
    for (const room of [0, 2]) {
      const parts = frame('team', 5, 0, { act: 'team', t: 5 }, { helpers: [{ id: 0, place: 0, age: 5 }, { id: 1, place: 1, age: 5 }], room })
      assert.ok(parts.filter(([, , w, h, color]) => w === 12 && h >= 7 && inkOf(color) === body).length >= 2)
    }
  })
  test('all of it, ears as well, is out of sight before it pops up', () => {
    become(id)
    const which = ARRIVALS.findIndex(({ name }) => name === 'Pops up and waves')
    const tallest = Math.min(HEIGHT, ...frame('idle', 0, 0, undefined, ALONE, 0, undefined, false, { arriving: { which, t: 0 } }).map(([, y]) => y))
    assert.ok(tallest >= HEIGHT - 0.5, `${tallest}`)
  })
})

import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { ANIMATIONS, ARRIVALS, become, CHARACTERS, current, DEFAULT, frame, HEIGHT, inkOf, WARDROBE } from '../../dist-dev/testing.mjs'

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

/** His head, as the only piece of that size, and how much lower than that he is still all there, in the middle of him. */
const headOf = parts => parts.findLast(([, , w, h, color]) => w === 20 && h === 12 && inkOf(color) === current().body)
describe('head and body', () => {
  for (const { id, name, isBird } of CHARACTERS) if (!isBird) test(`${name} has no gap under the head, however far that moves`, () => {
    become(id)
    let seen = 0
    for (const { name: what, lasts, draw } of ANIMATIONS) for (let t = 0; t < Math.max(30, lasts); t++) {
      const parts = draw(t)
      const head = headOf(parts)
      if (head === undefined || what.startsWith('Arrives')) continue
      seen++
      for (const x of [head[0] + 7, head[0] + 12]) for (let y = head[1] + 11.75; y < Math.min(HEIGHT, head[1] + 17); y += 0.5)
        assert.ok(parts.some(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h), `${what} at ${t}, ${y - head[1]} under the top of the head`)
    }
    assert.ok(seen > 1000, `${seen}`)
  })
  for (const { id, name, chest } of CHARACTERS) if (chest !== undefined) test(`${name} has the same chest at every computer that doesn't hide it, and beside them`, () => {
    become(id)
    for (const { name: what, lasts, draw } of ANIMATIONS) if (/computer [1-4]$|^(ponder|sleep|idle|Sways|Yawns|Stretches|Waves|Taps|Goes|Balances)/.test(what)) for (let t = 0; t < lasts; t++)
      assert.ok(draw(t).some(([, , w, , color]) => color === chest && w >= 4), `${what} at ${t}`)
  })
  for (const { id, name, isBird } of CHARACTERS) if (!isBird) test(`${name} keeps both arms under the chin at the computers`, () => {
    become(id)
    for (const { name: what, lasts, draw } of ANIMATIONS) if (/computer [1-4]$/.test(what)) for (let t = 0; t < lasts; t++) {
      const parts = draw(t)
      const [left, top] = headOf(parts).map((at, i) => (i === 0 ? at - 2 : at))
      // Everything in the coat's colour that goes past the head on either side.
      for (const [x, y, w, , color] of parts) if (inkOf(color) === current().body && ((x + w > left + 24 && x + w < left + 34) || (x < left && x > left - 6)))
        assert.ok(y >= top + 11, `${what} at ${t}: ${y - top} under the top of the head`)
    }
  })
  for (const { id, name } of CHARACTERS) test(`${name} has a nose or a beak whenever there are eyes to go with it`, () => {
    become(id)
    const colors = new Set()
    current().nose((x, y, w, h, color) => colors.add(color))
    const [nose] = colors
    const isThere = parts => parts.some(([, y, , , color]) => color === nose && y > 28)
    for (const what of ['spent', 'Turns round', 'idle', 'sleep', 'done']) {
      const { lasts, draw } = ANIMATIONS.find(({ name }) => name === what)
      for (let t = 0; t < lasts; t++) if (what !== 'Turns round' || t < 7 || t > 50) assert.ok(isThere(draw(t)), `${what} at ${t}`)
    }
  })
  for (const { id, name, isBird, paw } of CHARACTERS) if (!isBird) test(`${name} has no front leg on the floor on the side that holds something`, () => {
    become(id)
    // His right front paw as he sits, above its toes.
    const [x, y] = [headOf(ANIMATIONS.find(({ name }) => name === 'idle').draw(0))[0] + 11.75, HEIGHT - 1.25]
    const isDown = (what, t) => inkOf(ANIMATIONS.find(({ name }) => name === what).draw(t).findLast(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)[4]) === (paw ?? current().hand)
    assert.ok(isDown('idle', 0))
    for (const [what, from, to] of [['Has a coffee', 6, 72], ['Sweeps up', 8, 70], ['spent', 0, 240]]) for (let t = from; t < to; t++) assert.ok(!isDown(what, t), `${what} at ${t}`)
  })
  test('the tail stays with the body while the head moves', () => {
    become('calico')
    for (const what of ['command, computer 1', 'command, computer 3', 'command, computer 4', 'command, computer 5', 'Sways', 'Yawns', 'Stretches', 'Hums a tune']) {
      const { lasts, draw } = ANIMATIONS.find(({ name }) => name === what)
      const all = Array.from({ length: lasts }, (_, t) => draw(t))
      assert.ok(new Set(all.map(parts => String(headOf(parts)))).size > 1, `${what}: the head doesn't move`)
      assert.equal(new Set(all.map(parts => JSON.stringify(parts.filter(([, , , , color]) => color === '#3f3b3a')))).size, 1, what)
    }
  })
})

describe('what they wear', () => {
  const wearing = (outfit, arriving) => frame('idle', 5, 0, undefined, ALONE, 0, undefined, false, { outfit, ...(arriving && { arriving }) })
  /** Upstream has him at 12 from the left, after a margin of 12. */
  const LEFT = 24
  const everything = Object.entries(WARDROBE).flatMap(([slot, shelf]) => Object.keys(shelf).map(name => ({ [slot]: name })))
  /** What is on top at a place, in half pixels. */
  const at = (parts, x, y) => inkOf(parts.findLast(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)?.[4] ?? '#000000')

  test('every piece, on everyone, is inside the picture at rest and at each computer', () => {
    for (const { id } of CHARACTERS) for (const outfit of everything) {
      become(id)
      const all = [wearing(outfit), ...[0, 1, 2, 3, 4].map(computer => frame('code', 9, computer, { act: 'code', t: 9 }, ALONE, 0, undefined, false, { outfit }))]
      for (const part of all.flat()) {
        const [, y, w, h, color] = part
        assert.ok(part.slice(0, 4).every(Number.isFinite) && w > 0 && h > 0 && y >= 0 && y + h <= HEIGHT, `${id} in ${JSON.stringify(outfit)}: ${part}`)
        assert.match(inkOf(color), /^#[0-9a-f]{6}$/i)
        assert.ok(!THEIRS.has(inkOf(color).toLowerCase()), `${id} in ${JSON.stringify(outfit)} has upstream's colour`)
      }
    }
  })
  test('all of it is out of sight before it pops up, whatever they have on', () => {
    const which = ARRIVALS.findIndex(({ name }) => name === 'Pops up and waves')
    for (const { id } of CHARACTERS) for (const outfit of everything) {
      become(id)
      const top = Math.min(HEIGHT, ...wearing(outfit, { which, t: 0 }).map(([, y]) => y))
      assert.ok(top >= HEIGHT - 0.5, `${id} in ${JSON.stringify(outfit)}: ${top}`)
    }
  })
  test('clothes stay under the chin and off the paws of whoever has those', () => {
    for (const { id, isBird } of CHARACTERS) {
      if (isBird) continue
      become(id)
      const [bare, dressed] = [wearing({}), wearing({ clothes: 'suit' })]
      const isSame = y => Array.from({ length: 48 }, (_, i) => LEFT - 12 + i / 2 + 0.25).every(x => at(bare, x, y) === at(dressed, x, y))
      const changed = Array.from({ length: 40 }, (_, i) => 28 + i / 2 + 0.25).filter(y => !isSame(y))
      assert.ok(changed.length > 0 && changed[0] >= 40 && changed.at(-1) < 46.5, `${id}: ${changed}`)
    }
  })
  test('a sleeve goes along with the arm to the keys', () => {
    for (const { id } of CHARACTERS) {
      become(id)
      const suited = frame('code', 9, 0, { act: 'code', t: 9 }, ALONE, 0, undefined, false, { outfit: { clothes: 'suit' } })
      assert.ok(suited.some(([x, , w, , color]) => color === '#3f4c6b' && x + w >= LEFT + 12), id)
    }
  })
})

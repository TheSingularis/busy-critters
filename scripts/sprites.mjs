/** Draws the icons, a sprite sheet for every character, and the pictures in the README. Run it after a change to anyone. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ANIMATIONS, become, CHARACTERS, current, frame, HEIGHT, inkOf } from '../dist-dev/testing.mjs'
import { fill, picture, png } from './files.mjs'
import { ROOT } from './lib.mjs'

const draw = (onto, parts, scale, dx = 0, dy = 0) => parts.forEach(([x, y, w, h, color]) => fill(onto, dx + x * scale, dy + y * scale, w * scale, h * scale, inkOf(color)))
const save = (path, data) => {
  mkdirSync(join(ROOT, path, '..'), { recursive: true })
  writeFileSync(join(ROOT, path), data)
}
const COLUMNS = 8
const SCALE = 2
for (const { id } of CHARACTERS) {
  become(id)
  const wide = Math.max(...ANIMATIONS.map(({ width }) => width)) * SCALE
  const sheet = picture(wide * COLUMNS, HEIGHT * SCALE * ANIMATIONS.length)
  ANIMATIONS.forEach(({ lasts, draw: at }, row) => {
    for (let column = 0; column < COLUMNS; column++) draw(sheet, at(Math.floor((lasts * column) / COLUMNS)), SCALE, wide * column, HEIGHT * SCALE * row)
  })
  save(`docs/sprites/${id}.png`, png([sheet]))
}
save('docs/sprites/index.json', `${JSON.stringify({ columns: COLUMNS, cell: { width: Math.max(...ANIMATIONS.map(({ width }) => width)) * SCALE, height: HEIGHT * SCALE }, rows: ANIMATIONS.map(({ name, lasts }) => ({ name, tenthsOfASecond: Math.round(lasts) })) }, null, 2)}\n`)

/** Everyone in a grid at one moment. */
const everyone = (at, scale = 2) => {
  const onto = picture(3 * 96 * scale, 3 * HEIGHT * scale)
  CHARACTERS.forEach(({ id }, i) => {
    become(id)
    draw(onto, at(i), scale, (i % 3) * 96 * scale, Math.floor(i / 3) * HEIGHT * scale)
  })
  return onto
}
const WORK = ['command', 'reply', 'code', 'read', 'web']
save('docs/characters.png', png(Array.from({ length: 60 }, (_, t) => everyone(i => frame(WORK[i % 5], t, i % 5, { act: WORK[i % 5], t }))), 100))
save('docs/standing.png', png([everyone(() => frame('idle', 5, 0))]))

// ---- Icons: a face on a tile, since a whole critter with its tail is too small to see in a toolbar ----

const [FACE, TILE] = ['black', '#f0b040']
/** The smallest icons, one letter for each pixel, because the real drawing has more detail than fits. A dot is the tile. */
const INK = { b: '#45434f', i: '#94707f', y: '#f2c744', p: '#1f1e1d', m: '#64616f', n: '#c08090' }
const SMALL = [
  '................',
  '................',
  '..b..........b..',
  '..bb........bb..',
  '..bibb....bbib..',
  '..bbbbbbbbbbbb..',
  '..bbbbbbbbbbbb..',
  '..bypybbbbypyb..',
  '..bypybbbbypyb..',
  '..bypybnnbypyb..',
  '..bbbbmmmmbbbb..',
  '..bbbbmppmbbbb..',
  '..bbbbbbbbbbbb..',
  '...bbbbbbbbbb...',
  '................',
  '................',
]
const small = scale => {
  const size = SMALL.length * scale
  const icon = picture(size, size)
  fill(icon, scale, 0, size - 2 * scale, size, TILE)
  fill(icon, 0, scale, size, size - 2 * scale, TILE)
  SMALL.forEach((row, y) => [...row].forEach((ink, x) => ink !== '.' && fill(icon, x * scale, y * scale, scale, scale, INK[ink])))
  return icon
}
/** The real face, on a tile of 32 by 32 of its pixels. */
const face = (scale, clear, isSquare = false) => {
  become(FACE)
  const { body, iris, tall, top: ears, front, nose } = current()
  // Only his face, on a plain square, so that it stays as it is in the stores whatever is done to the rest of him.
  const [wide, down] = [24, 16]
  const parts = []
  const at = (dx, dy, isInside = false) => (x, y, w, h, color) => {
    const [x2, y2] = isInside ? [Math.min(x + w, wide), Math.min(y + h, down)] : [x + w, y + h]
    parts.push([x + dx, y + dy, x2 - x, y2 - y, color])
  }
  at(0, 0)(0, 1, wide, down - 1, body)
  at(0, 0)(1, 0, wide - 2, 1, body)
  ears(at(0, 0))
  front(at(0, 0, true), down)
  for (const x of [4, 18]) {
    at(0, 0)(x - 1, 4, 4, 4, iris)
    at(0, 0)(x, 4, 2, 4, INK.p)
  }
  nose(at(12, 4))
  const [dx, dy] = [(32 - wide) / 2, (32 - down + tall) / 2]
  const size = 32 * scale + 2 * clear
  const icon = picture(size, size)
  if (isSquare) fill(icon, 0, 0, size, size, TILE)
  else [[2, 0], [1, 1], [0, 2]].forEach(([x, y]) => fill(icon, clear + x * scale, clear + y * scale, (32 - 2 * x) * scale, (32 - 2 * y) * scale, TILE))
  for (const [x, y, w, h, color] of parts) {
    const [x1, y1, x2, y2] = [Math.max(x, 0), Math.max(y, -tall), Math.min(x + w, wide), Math.min(y + h, down)]
    if (x2 <= x1 || y2 <= y1) continue
    const [a, b] = [Math.round((x1 + dx) * scale), Math.round((y1 + dy) * scale)]
    fill(icon, clear + a, clear + b, Math.max(1, Math.round((x2 + dx) * scale) - a), Math.max(1, Math.round((y2 + dy) * scale) - b), inkOf(color))
  }
  return icon
}
save('static/icon16.png', png([small(1)]))
save('static/icon32.png', png([face(1, 0)]))
save('static/icon48.png', png([small(3)]))
// The Chrome Web Store wants 16 clear pixels around the art in this one.
save('static/icon128.png', png([face(3, 16)]))
save('store/logo-300.png', png([face(9, 6, true)]))
console.log(`Drew ${CHARACTERS.length} sprite sheets, two pictures, four icons and the store logo.`)

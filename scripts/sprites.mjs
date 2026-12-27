/** Draws the icons, a sprite sheet for every character, and the pictures in the README. Run it after a change to anyone. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ANIMATIONS, become, CHARACTERS, frame, HEIGHT, inkOf } from '../dist-dev/testing.mjs'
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

become(CHARACTERS[0].id)
const parts = frame('idle', 5, 0)
const edge = i => [Math.min(...parts.map(part => part[i])), Math.max(...parts.map(part => part[i] + part[i + 2]))]
const [[x1, x2], [y1, y2]] = [edge(0), edge(1)]
// The Chrome Web Store wants 16 clear pixels around the art in the largest one.
for (const [size, clear] of [[16, 0], [48, 2], [128, 16]]) {
  const icon = picture(size, size)
  const scale = (size - clear * 2) / Math.max(x2 - x1, y2 - y1)
  const [dx, dy] = [(size - (x2 - x1) * scale) / 2 - x1 * scale, (size - (y2 - y1) * scale) / 2 - y1 * scale]
  parts.forEach(([x, y, w, h, color]) => {
    const [a, b] = [Math.round(dx + x * scale), Math.round(dy + y * scale)]
    fill(icon, a, b, Math.max(1, Math.round(dx + (x + w) * scale) - a), Math.max(1, Math.round(dy + (y + h) * scale) - b), inkOf(color))
  })
  save(`static/icon${size}.png`, png([icon]))
}
console.log(`Drew ${CHARACTERS.length} sprite sheets, two pictures and three icons.`)

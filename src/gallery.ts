/** Every animation there is, side by side. Add `?t=20` to the address to hold them all at one moment, and `?dark`. */
import { ARRIVALS } from 'upstream/arrivals'
import { IDLES } from 'upstream/idles'
import { frame, HELPER_WIDTH, WIDTH } from 'upstream/scenes'
import type { Part, Scene } from 'upstream/scenes'
import { paintParts } from './pet'

const asked = new URLSearchParams(location.search)
document.body.classList.toggle('dark', asked.has('dark'))
const held = asked.get('t')
const all: { name: string; room: number; draw: (t: number) => Part[] }[] = []
const add = (name: string, draw: (t: number) => Part[], room = 0): void => void all.push({ name, room, draw })
const ALONE = { helpers: [], room: 0 }

for (const scene of ['ponder', 'done', 'sleep', 'spent', 'compact', 'idle'] as Scene[]) add(scene, t => frame(scene, scene === 'done' ? t % 30 : t, 0))
for (const scene of ['think', 'command', 'reply', 'code', 'read', 'web', 'stuck'] as const)
  for (let computer = 0; computer < 5; computer++) add(`${scene}, computer ${computer + 1}`, t => frame(scene, t, computer, { act: scene === 'think' ? 'code' : scene, t }))
const mini = (id: number, t: number, cut?: 'failed') => ({ id, place: id, age: t, isBlinking: t % 40 < 2, ...(cut && { cut, leaving: t % 22 }) })
add('team', t => frame('team', t, 0, { act: 'team', t }, { helpers: [mini(0, t), mini(1, t + 9), mini(2, t, 'failed')], room: 3 }), 3)
add('team, no room', t => frame('team', t, 2, { act: 'team', t }, { helpers: [mini(0, t), mini(1, t + 9)], room: 0 }))
IDLES.forEach(({ name, lasts }, which) => add(name, t => frame('idle', t, 0, undefined, ALONE, 0, { which, t: t % lasts })))
ARRIVALS.forEach(({ name, lasts }, which) => add(`Arrives: ${name}`, t => frame('idle', 0, 0, undefined, ALONE, 0, undefined, false, { arriving: { which, t: (t * 3) % (lasts + 20) } })))

const canvases = all.map(({ name }) => {
  const [figure, canvas, caption] = [document.createElement('figure'), document.createElement('canvas'), document.createElement('figcaption')]
  caption.textContent = name
  figure.append(canvas, caption)
  document.querySelector('main')?.append(figure)
  return canvas
})
const draw = (t: number): void => all.forEach(({ room, draw }, i) => {
  const canvas = canvases[i]
  if (canvas) paintParts(canvas, draw(t), WIDTH + room * HELPER_WIDTH, 2)
})
if (held !== null) draw(Number(held))
else setInterval(() => draw((performance.now() / 100) % 6000), 33)

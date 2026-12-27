/** Every animation, as something that draws a moment of it. New idles and arrivals upstream turn up here by themselves. */
import { ARRIVALS } from 'upstream/arrivals'
import { IDLES } from 'upstream/idles'
import { COMPUTERS, frame, HELPER_WIDTH, WIDTH } from 'upstream/scenes'
import type { Part, Scene } from 'upstream/scenes'

/** `lasts` is in tenths of a second, as `t` is. One without a length of its own goes on for as long as you like. */
export type Animation = { name: string; width: number; lasts: number; draw: (t: number) => Part[] }
const ALONE = { helpers: [], room: 0 }
const all: Animation[] = []
const add = (name: string, lasts: number, draw: (t: number) => Part[], room = 0): void => void all.push({ name, lasts, width: WIDTH + room * HELPER_WIDTH, draw })

for (const [scene, lasts] of [['ponder', 32], ['done', 30], ['sleep', 60], ['spent', 240], ['compact', 45], ['idle', 10]] as const) add(scene, lasts, t => frame(scene as Scene, scene === 'done' ? t % 30 : t, 0))
for (const [scene, lasts] of [['think', 32], ['command', 60], ['reply', 60], ['code', 56], ['read', 49], ['web', 60], ['stuck', 140]] as const)
  for (let computer = 0; computer < COMPUTERS; computer++) add(`${scene}, computer ${computer + 1}`, lasts, t => frame(scene, t, computer, { act: scene === 'think' ? 'code' : scene, t }))
const mini = (id: number, t: number, cut?: 'failed') => ({ id, place: id, age: t, isBlinking: t % 40 < 2, ...(cut && { cut, leaving: t % 22 }) })
add('team', 60, t => frame('team', t, 0, { act: 'team', t }, { helpers: [mini(0, t), mini(1, t + 9), mini(2, t, 'failed')], room: 3 }), 3)
add('team, no room', 60, t => frame('team', t, 2, { act: 'team', t }, { helpers: [mini(0, t), mini(1, t + 9)], room: 0 }))
IDLES.forEach(({ name, lasts }, which) => add(name, lasts, t => frame('idle', t, 0, undefined, ALONE, 0, { which, t: t % lasts })))
// These are counted in frames, of which there are three to a tenth of a second.
ARRIVALS.forEach(({ name, lasts }, which) => add(`Arrives: ${name}`, lasts / 3, t => frame('idle', 0, 0, undefined, ALONE, 0, undefined, false, { arriving: { which, t: Math.min(lasts, (t * 3) % (lasts + 20)) } })))

export const ANIMATIONS: readonly Animation[] = all

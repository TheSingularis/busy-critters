/**
 * The characters, as upstream sees them. The build gives this file to every upstream module that asks for `./pixels`, so
 * upstream's own scenes, idles and arrivals draw whoever was picked. Everything not redefined here is upstream's.
 */
import * as up from 'upstream/pixels'
import { current } from './characters'
import type { Draw } from './characters'

export * from 'upstream/pixels'

/**
 * What upstream calls the character's body and hand colours. It compares and passes them on but never looks inside, so
 * they can be names here, and `inkOf` gives the real colour as it is painted.
 */
export const CLAY = 'coat'
export const HAND = 'hand'
export const inkOf = (color: string): string => (color === CLAY ? current().body : color === HAND ? current().hand : color)

const { paint, dressed } = up
const from = (x: number, y: number): Draw => (a, b, w, h, color) => up.put(x + a, y + b, w, h, color)

/** Upstream only uses this directly for small things on a screen, where the coat's colour is a highlight. */
export const put = (x: number, y: number, w: number, h: number, color: string): void => up.put(x, y, w, h, color === CLAY ? current().accent : color)
/**
 * Upstream draws its small figures in place, as one plain rectangle each, and gives their legs the body's colour. All of
 * them are told by their size here, so that new small figures upstream become this character as well.
 */
export const r = (x: number, y: number, w: number, h: number, color: string): void => {
  const { iris, foot, accent, rim, small } = current()
  if (color === up.INK && w === 2 && h === 4 && iris !== undefined) up.r(x - 1, y, 4, 4, iris)
  if (color !== CLAY) return up.r(x, y, w, h, color)
  if ((w === 1 && h >= 2 && h <= 3) || (w === 2 && h >= 2 && h <= 5 && (h > 2 || y === 43))) return up.r(x, y, w, h, foot)
  if (h <= 2 && w > 2) return up.r(x, y, w, h, accent)
  const isFigure = w >= 10 && w <= 16 && h >= 7
  if (isFigure && rim !== undefined) up.put(Math.round(x) - 0.5, Math.round(y) - 0.5, w + 1, h + 1, rim)
  up.r(x, y, w, h, CLAY)
  if (isFigure) small(from(Math.round(x), Math.round(y)), w)
}

const shape = (x: number, y: number, h: number): void => {
  const { behind, top } = current()
  const d = from(x, y)
  behind?.(d, h)
  d(0, 1, 24, h - 1, CLAY)
  d(1, 0, 22, 1, CLAY)
  top(d)
}
export const body = (at: number, high: number, h = 16): void => {
  const { rim, front, over, behind } = current()
  const [x, y, tall] = [Math.round(at + paint.lean), Math.round(high), Math.round(h)]
  if (rim !== undefined) up.drawnBy(() => shape(x, y, tall)).forEach(([a, b, w, down]) => up.put(a - 0.5, b - 0.5, w + 1, down + 1, rim))
  shape(x, y, tall)
  paint.head = [x, y]
  if (dressed.hat !== undefined) Object.assign(dressed.hat, { x, y })
  if (up.isBack()) {
    if (behind !== undefined) from(x, y)(11, 6, 2, tall - 7, HAND)
  } else up.within(x, y - current().tall, x + 24, y + tall, () => front(from(x + paint.turned, y), tall))
  over?.(from(x, y))
  dressed.body?.(x, y, tall)
}
export const stub = (x: number, y: number, isRight = false): void => {
  const [left, top] = [x + paint.lean, y - paint.shrug]
  up.r(left, top, 5, 4, CLAY)
  // Upstream moves whatever counts as a sleeve along with the arm, and that is how its tip waves too.
  const { length } = paint.parts
  up.r(isRight ? left + 3 : left, top + 1, 2, 4, HAND)
  const { rim } = current()
  if (rim !== undefined) [top - 0.5, top + 4].forEach(y => up.put(Math.round(left) + (isRight ? 0 : 2), Math.round(y * 2) / 2, 3, 0.5, rim))
  dressed.arm?.(Math.round(left), Math.round(top), isRight)
  dressed.sleeve = paint.parts.length - length
}
export const legs = (x: number, y: number): void => [2, 6, 16, 20].forEach(q => up.r(x + q, y - 1, 2, 5, current().foot))
export const hand = (x: number, y: number): void => up.r(x, y - paint.shrug, 4, 4, HAND)

/** How often there was a nose: an answer to a click draws the eyes from inside these, and then there is one already. */
let noses = 0
export const eyes = (ahead: number, high: number, look: up.Look, apart = 12): void => {
  const { iris, lid, nose } = current()
  const before = noses
  const { length } = paint.parts
  up.eyes(ahead, high, look, apart)
  if (noses !== before) return
  noses += 1
  const isOpen = look === 'open' && !paint.isBlinking
  if (isOpen ? iris !== undefined : lid !== undefined) {
    const drawn = paint.parts.splice(length)
    if (isOpen && iris !== undefined) [ahead, ahead + apart].forEach(x => up.r(Math.round(x) - 1, high, 4, 4, iris))
    paint.parts.push(...drawn.map(([x, y, w, h, color]): up.Part => [x, y, w, h, isOpen || lid === undefined || color !== up.INK ? color : lid]))
  }
  nose(from(Math.round(ahead + apart / 2) + 1, Math.round(high)))
}

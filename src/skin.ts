/**
 * The owl. The build gives this file to every upstream module that asks for `./pixels`, so upstream's own scenes, idles
 * and arrivals draw the owl without being edited. Everything not redefined here is upstream's.
 */
import * as up from 'upstream/pixels'

export * from 'upstream/pixels'

/** These two names are what upstream calls the character's body and hand colours. */
export const CLAY = '#6f60a8'
export const HAND = '#4d4183'
const FACE = '#f1e8d8'
const FLECK = '#9d90cf'
const FOOT = '#e8a33d'
const { paint, dressed } = up

/** A pale face with two tufts over it, for a body of any size. */
const head = (x: number, y: number, w: number, tuft: number): void => {
  const mid = Math.ceil(tuft / 2)
  up.r(x, y - mid, tuft, mid, CLAY)
  up.r(x + w - tuft, y - mid, tuft, mid, CLAY)
  up.r(x, y - tuft, mid, tuft - mid, CLAY)
  up.r(x + w - mid, y - tuft, mid, tuft - mid, CLAY)
}

/**
 * Upstream draws its small figures in place, as one plain rectangle each, and gives their legs the body's colour. Both
 * are told by their size here, so that new small figures upstream become owls as well.
 */
export const r = (x: number, y: number, w: number, h: number, color: string): void => {
  if (color !== CLAY) return up.r(x, y, w, h, color)
  if ((w === 1 && h >= 2 && h <= 3) || (w === 2 && h >= 2 && h <= 5 && (h > 2 || y === 43))) return up.r(x, y, w, h, FOOT)
  up.r(x, y, w, h, color)
  if (w < 10 || w > 16 || h < 7) return
  const isBig = w > 12
  head(x, y, w, 2)
  up.r(x + 1, y + 1, w - 2, isBig ? 6 : 4, FACE)
  up.r(x + w / 2 - 1, y + (isBig ? 5 : 4), 2, 1, FOOT)
}

export const body = (x: number, y: number, h = 16): void => {
  const left = x + paint.lean
  up.r(left, y + 1, 24, h - 1, CLAY)
  up.r(left + 1, y, 22, 1, CLAY)
  head(left, y + 1, 24, 5)
  paint.head = [Math.round(left), Math.round(y)]
  // The face goes round with him when he turns his back.
  up.within(left, y, left + 24, y + h, () => {
    up.r(left + 2 + paint.turned, y + 2, 20, 8, FACE)
    up.r(left + 1 + paint.turned, y + 3, 22, 6, FACE)
    if (h >= 15 && !up.isBack()) [[6, 12], [11, 13], [16, 12]].forEach(([a = 0, b = 0]) => up.r(left + a + paint.turned, y + b, 2, 1, FLECK))
  })
  if (dressed.hat !== undefined) Object.assign(dressed.hat, { x: Math.round(left), y: Math.round(y) })
  dressed.body?.(Math.round(left), Math.round(y), Math.round(h))
}

export const stub = (x: number, y: number, isRight = false): void => {
  const [left, top] = [x + paint.lean, y - paint.shrug]
  up.r(left, top, 5, 4, CLAY)
  // Upstream moves whatever counts as a sleeve along with the arm, and that is how the tip of his wing waves too.
  const { length } = paint.parts
  up.r(isRight ? left + 3 : left, top + 1, 2, 4, HAND)
  dressed.arm?.(Math.round(left), Math.round(top), isRight)
  dressed.sleeve = paint.parts.length - length
}
export const legs = (x: number, y: number): void => [2, 6, 16, 20].forEach(q => up.r(x + q, y - 1, 2, 5, FOOT))
export const hand = (x: number, y: number): void => up.r(x, y - paint.shrug, 4, 4, HAND)

/** How often he was given a beak: his answer to a click draws his eyes from inside these, and then he has one already. */
let beaks = 0
export const eyes = (ahead: number, high: number, look: up.Look, apart = 12): void => {
  const before = beaks
  up.eyes(ahead, high, look, apart)
  if (beaks !== before) return
  beaks += 1
  up.r(ahead + apart / 2, high + 4, 2, 2, FOOT)
}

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
  if (build !== 'old' && w === 2 && y === 43 && h <= 5) return newFoot(step++ % 4, x, y, h)
  if ((w === 1 && h >= 2 && h <= 3) || (w === 2 && h >= 2 && h <= 5 && (h > 2 || y === 43))) return up.r(x, y, w, h, foot)
  if (h <= 2 && w > 2) return up.r(x, y, w, h, accent)
  const isFigure = w >= 10 && w <= 16 && h >= 7
  if (isFigure && rim !== undefined) up.put(Math.round(x) - 0.5, Math.round(y) - 0.5, w + 1, h + 1, rim)
  up.r(x, y, w, h, CLAY)
  if (isFigure) small(from(Math.round(x), Math.round(y)), w)
}


// ---- PROTOTYPE of other builds: 'old', 'stand' or 'sit' ----
let build: 'old' | 'stand' | 'sit' = 'old'
export const setBuild = (to: 'old' | 'stand' | 'sit'): void => void (build = to)
/** How far down his chin is. */
const CHIN = 12
type Arm = { at: number; n: number; y: number; isRight: boolean; parts: up.Part[] }
let arms: Arm[] = []
let folded: boolean[] = []
let wasSat = false
let step = 0
const isOwl = (): boolean => current().id === 'owl'
const isBird = (): boolean => isOwl() || current().id === 'penguin'

const shape = (x: number, y: number, h: number): void => {
  const { behind, top } = current()
  const d = from(x, y)
  if (build === 'old') {
    behind?.(d, h)
    d(0, 1, 24, h - 1, CLAY)
    d(1, 0, 22, 1, CLAY)
    top(d)
    return
  }
  const inset = build === 'sit' ? 4 : 5
  behind?.((a, b, w, down, color) => d(a + (isBird() ? 0 : inset), b, w, down, color), h + (h >= 13 && h <= 16 ? 2 : 0))
  if (isBird()) {
    // One egg from head to foot.
    d(0, 2, 24, h - 3, CLAY)
    d(1, 1, 22, h - 1, CLAY)
    d(2, 0, 20, h, CLAY)
  } else {
    if (h > CHIN) d(inset, CHIN - 1, 24 - inset * 2, h - CHIN + 1, CLAY)
    if (build === 'sit' && h > CHIN + 2) d(inset - 1, CHIN + 2, 26 - inset * 2, h - CHIN - 2, CLAY)
    // Ears at the very sides go straight down into his cheeks.
    const high = current().ears[0]?.[0] === 0 ? 1 : 2
    d(0, high, 24, CHIN - 2 - high, CLAY)
    d(1, 1, 22, CHIN - 2, CLAY)
    d(2, 0, 20, CHIN, CLAY)
  }
  top((a, b, w, down, color) => b < CHIN && d(a, b, w, down, color))
}
/** Under his arms: from beside his cheeks when they are up, to under them when they are down. */
const settle = (x: number, y: number): void => {
  for (const { at, n, y: armY, isRight, parts } of arms) {
    if (parts !== paint.parts) continue
    const up = Math.max(0, y + 8 - armY)
    const down = Math.max(0, 4 - up)
    const isHidden = up < 1 && (isBird() || (build === 'sit' && step > 0))
    const into = isHidden ? 9 : Math.max(0, 3 - up * 0.75)
    if (isHidden && isBird()) folded.push(isRight)
    for (let i = at; i < at + n; i++) {
      const [a, b, w, h, color] = parts[i]!
      parts[i] = [Math.round(a + (isRight ? -into : into)), isHidden ? b - 4 : b + down, w, h, color]
    }
  }
  arms = []
}
export const body = (at: number, high: number, h = 16): void => {
  const { rim, front, over, behind } = current()
  const [x, y, tall] = [Math.round(at + paint.lean), Math.round(high), Math.round(h)]
  folded = []
  if (build !== 'old') settle(x, y)
  const hasLegs = build !== 'old' && step > 0
  wasSat = build === 'sit' && step > 0 && !isBird()
  step = 0
  if (rim !== undefined) up.drawnBy(() => shape(x, y, tall)).forEach(([a, b, w, down]) => up.put(a - 0.5, b - 0.5, w + 1, down + 1, rim))
  shape(x, y, tall)
  // No line between him and his legs.
  if (hasLegs && rim !== undefined) {
    const [a, w] = isBird() ? [1, 22] : wasSat ? [3, 18] : [5, 14]
    from(x, y)(a, tall - 1, w, 1.5, CLAY)
  }
  paint.head = [x, y]
  if (dressed.hat !== undefined) Object.assign(dressed.hat, { x, y })
  if (up.isBack()) {
    if (behind !== undefined) from(x, y)(11, 6, 2, tall - 7, HAND)
  } else {
    const isWhole = build === 'old' || isBird()
    up.within(x, y - current().tall, x + 24, y + (isWhole ? tall : CHIN), () => front(from(x + paint.turned, y), tall))
    if (!isWhole && tall > CHIN) {
      const d = from(x + paint.turned, y)
      const { chest } = current()
      if (chest !== undefined) up.within(x + 5, y, x + 19, y + tall, () => d(8, CHIN, 8, tall - CHIN, chest))
      up.within(x + 3, y, x + 21, y + tall, () => d(3, CHIN, 18, 0.5, HAND))
    }
  }
  // Wings, folded against his sides.
  folded.forEach(isRight => {
    const d = from(x, y)
    d(isRight ? 21 : 0, 9, 3, tall - 11, HAND)
    d(isRight ? 22 : 0, tall - 2, 2, 1, HAND)
  })
  if (wasSat && !up.isBack()) {
    // His front legs, side by side in front of him.
    const d = from(x + paint.turned, y)
    ;[7, 11.75, 16.5].forEach(a => d(a, CHIN + 1.5, 0.5, tall - CHIN, HAND))
  }
  over?.(from(x, y))
  dressed.body?.(x, y, tall)
}
export const stub = (x: number, y: number, isRight = false): void => {
  const [left, top] = [x + paint.lean, y - paint.shrug]
  const at = paint.parts.length
  up.r(left, top, 5, 4, CLAY)
  // Upstream moves whatever counts as a sleeve along with the arm, and that is how its tip waves too.
  const { length } = paint.parts
  if (build === 'old') up.r(isRight ? left + 3 : left, top + 1, 2, 4, HAND)
  else up.r(left + (isRight ? 1 : 0), top + 3, 4, 2, HAND)
  const { rim } = current()
  if (rim !== undefined) [top - 0.5, top + 4].forEach(y => up.put(Math.round(left) + (isRight ? 0 : 2), Math.round(y * 2) / 2, 3, 0.5, rim))
  dressed.arm?.(Math.round(left), Math.round(top), isRight)
  dressed.sleeve = paint.parts.length - length
  arms.push({ at, n: paint.parts.length - at, y: top, isRight, parts: paint.parts })
}
/** One of the four that upstream draws. Two are left, with the rest of the body over them. */
const newFoot = (i: number, x: number, y: number, h: number): void => {
  if (i === 1 || i === 2) return
  const { foot, rim, sock = foot } = current()
  const isLeft = i === 0
  const base = x - (isLeft ? 2 : 20)
  const lifted = 5 - h
  const put = (a: number, b: number, w: number, down: number, color: string): void => {
    if (down > 0) up.r(base + a, y + b, w, down, color)
  }
  const line = (a: number, b: number, w: number, down: number): void => {
    if (rim !== undefined && down > 0) up.put(Math.round(base + a) - 0.5, y + b, w + 1, down + 0.5, rim)
  }
  if (isBird()) {
    if (isLeft) {
      line(1, 0, 22, 1)
      line(3, 1, 18, 1.5)
      put(1, 0, 22, 1, CLAY)
      put(3, 1, 18, 2, CLAY)
    }
    const a = isLeft ? 5 : 14
    put(a, 3 - lifted, 5, 1, foot)
    ;[0, 2, 4].forEach(toe => put(a + toe, 4 - lifted, 1, 1, foot))
    return
  }
  if (build === 'stand') {
    const a = isLeft ? 5 : 13
    line(a, 0, 6, 5 - lifted)
    put(a, 0, 6, 5 - lifted, CLAY)
    line(a - (isLeft ? 1 : 0), 3 - lifted, 7, 2)
    put(a - (isLeft ? 1 : 0), 3 - lifted, 7, 2, sock)
    if (isLeft) put(10, 0, 4, 2, CLAY)
    return
  }
  // Haunches at the sides, and front paws together in the middle.
  if (isLeft) {
    line(2, 0, 20, 4.5)
    line(1, 1, 22, 3.5)
    put(2, 0, 20, 5, CLAY)
    put(1, 1, 22, 4, CLAY)
    up.put(base + 7, y, 0.5, 5, HAND)
    up.put(base + 16.5, y, 0.5, 5, HAND)
    put(1, 4, 5, 1, sock)
    put(18, 4, 5, 1, sock)
  }
  up.put(base + (isLeft ? 7.5 : 12), y + 3 - lifted, 4.5, 2, sock)
  if (!isLeft) up.put(base + 11.75, y, 0.5, 5, HAND)
}
export const legs = (x: number, y: number): void => {
  if (build === 'old') return [2, 6, 16, 20].forEach(q => up.r(x + q, y - 1, 2, 5, current().foot))
  ;[2, 6, 16, 20].forEach((q, i) => newFoot(i, x + q, y - 1, 5))
  step = 4
}
export const hand = (x: number, y: number): void => {
  const [left, top] = paint.head
  const [across, down] = [x - left, y - paint.shrug - top]
  // The arm it is on, from under his chin.
  if (build !== 'old' && across >= 22 && across <= 30 && down >= 5 && down <= 13) {
    const { rim } = current()
    const parts = [[left + 18, top + CHIN, 7, 3], [left + 23, Math.max(top + down + 2, top + 10), x - left - 21, 3]] as const
    if (rim !== undefined) parts.forEach(([a, b, w, h]) => up.put(Math.round(a) - 0.5, Math.round(b) - 0.5, Math.round(w) + 1, h + 1, rim))
    parts.forEach(([a, b, w, h]) => up.r(a, b, w, h, CLAY))
  }
  up.r(x, y - paint.shrug, 4, 4, HAND)
}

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

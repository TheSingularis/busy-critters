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
  // His toes, sitting on the floor: he has feet of his own now.
  if (build !== 'old' && !isBird() && color === HAND && w === 5 && h === 2 && y === 46) return
  if (color !== CLAY) return up.r(x, y, w, h, color)
  if (build !== 'old' && w === 2 && y === 43 && h <= 5) return newFoot(step++ % 4, x, y, h)
  if ((w === 1 && h >= 2 && h <= 3) || (w === 2 && h >= 2 && h <= 5 && (h > 2 || y === 43))) return up.r(x, y, w, h, foot)
  if (h <= 2 && w > 2) return up.r(x, y, w, h, accent)
  const isFigure = w >= 10 && w <= 16 && h >= 7
  if (isFigure && rim !== undefined) up.put(Math.round(x) - 0.5, Math.round(y) - 0.5, w + 1, h + 1, rim)
  up.r(x, y, w, h, CLAY)
  if (isFigure) small(from(Math.round(x), Math.round(y)), w)
}


// ---- PROTOTYPE of other builds ----
type Build = 'old' | 'hind' | 'fours' | 'turned'
let build: Build = 'old'
type Way = 'sit' | 'stand' | 'work'
/** Whether he sits, is on his feet, or is on his feet with one paw on the keys. */
let way: Way = 'sit'
export const setBuild = (to: Build, how: Way = 'sit'): void => {
  build = to
  way = how
}
/**
 * Him on his feet: from how far left of his head and how far under its top, then a letter for each pixel. b coat, s shade,
 * l light, c chest, m marking, k line, p paw, q a paw on the far side, f a leg on the far side, t tail, e its tip.
 */
type Sprite = { x: number; y: number; rows: readonly string[] }
const HIND = [
  '......sbbbccccccccbbbs......',
  '.....sbbbbbccccccbbbbbs.....',
  '....mmbsbbbbccccbbbbsbmm....',
  '....sbbsbbbbbccbbbbbsbbs....',
  '....pppsbbbbbbbbbbbbsppp....',
  '.......sbbbbbssbbbbbs.......',
  '.......mmbbbs..sbbbmm.......',
  '......pppppp....pppppp......',
]
const FOURS = [
  'ee..................................',
  'tt..................................',
  'tt..................................',
  '.tt...bbbbbbb.......................',
  '.tttbbbmbbmbbb......................',
  '..ttbbbmbbmbbmb.....................',
  '...sbbbmbbmbbmbbbbbbbbbbbbbbbb......',
  '...sbbbmbbmbbmbbbbbbbbbbbbbbbb......',
  '...sbbbbbbmbbmbbmbbbbbbcccccbbs.....',
  '...sbbbbbbbbbmbbmbbbbbbbccccbbs.....',
  '...sbbmbbsbbbbbbmbbbbbsbbccbbbs.....',
  '...sbbbbbsslllllllllbbsbbbbbbs......',
  '....sbmbs.ffflllll..sbbbbsfff.......',
  '....sbbs..fff.......sbmbs.fff.......',
  '....sbbbs.fff.......sbbbs.fff.......',
  '....ppppp.qqqq......ppppp.qqqq......',
]
const TURNED = [
  '......sbbbbbbbcccccbs.......',
  '.....sbbbbbbbbbcccccbs......',
  '....mmmbbbbsbbbbccccbs......',
  '...sbbbbbbbsbbbbscccbs......',
  '...mmmmbbbbssbbppplbbs......',
  '...sbbbbsssssbbpppbbs.......',
  '...ssbbsbbbbbbs.fffs........',
  '....ssspppppppp.qqqqq.......',
]
const STANDS: Readonly<Record<Exclude<Build, 'old'>, { stand: Sprite; work: Sprite; hasTail?: boolean }>> = {
  // The arm on the keys is drawn with its paw, so it is missing here.
  hind: { stand: { x: -2, y: 12, rows: HIND }, work: { x: -2, y: 12, rows: HIND.map((row, j) => (j < 2 ? row : `${row.slice(0, 20)}${j < 7 ? 's' : row.slice(20, 21)}${j === 7 ? row.slice(21) : ''}`)) } },
  fours: { stand: { x: -14, y: 4, rows: FOURS }, work: { x: -14, y: 4, rows: FOURS.map((row, j) => (j < 11 ? row : j === 11 ? '...sbbbbbsslllllllllbbbbbbbbs' : `${row.slice(0, 19)}.......${row.slice(26)}`)) }, hasTail: true },
  turned: { stand: { x: -2, y: 12, rows: TURNED }, work: { x: -2, y: 12, rows: TURNED.map((row, j) => (j === 2 ? '....mmmbbbbbbbbbccccbs......' : j === 3 ? '...sbbbbbbbbbbbbbcccbs......' : j === 4 ? '...mmmmbbbbbbbbbblcbbs......' : j === 5 ? '...sbbbbsssssbbbbbbbs.......' : row)) } },
}
const mix = (a: string, b: string, much: number): string =>
  `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - much) + parseInt(b.slice(i, i + 2), 16) * much).toString(16).padStart(2, '0')).join('')}`
/** What he is painted with, from the few colours every character has. */
const paints = (): Readonly<Record<string, string>> => {
  const { body: coat, hand: dark, sock = dark, chest = mix(coat, '#ffffff', 0.3), tail = dark, tip = tail, shade = mix(coat, dark, 0.6) } = current()
  const far = mix(shade, '#000000', 0.12)
  const inks = { b: CLAY, s: shade, l: mix(chest, coat, 0.4), c: chest, k: far, f: far, p: sock, q: mix(sock, '#000000', 0.18), t: tail, e: tip }

  return up.isBack() ? { ...inks, c: CLAY, l: CLAY } : inks
}
/** Sitting: haunches at the sides, and front paws together in the middle. */
const sitting = (d: Draw, isReaching = false): void => {
  const { sock = HAND, chest } = current()
  d(4, 12, 16, 2, CLAY)
  d(3, 14, 18, 2, CLAY)
  d(2, 15, 20, 5, CLAY)
  d(1, 16, 22, 4, CLAY)
  if (up.isBack()) return
  if (current().id === 'dog' && chest !== undefined) d(8, 12, 8, 4, chest)
  const lines = isReaching ? [7, 11.75] : [7, 11.75, 16.5]
  lines.forEach(a => d(a, CHIN + 1.5, 0.5, 6.5, HAND))
  ;[1, 18].forEach(a => d(a, 19, 5, 1, sock))
  d(7.5, 18, 4.25, 2, sock)
  if (!isReaching) d(12.25, 18, 4.25, 2, sock)
}
const standing = (d: Draw, { x, y, rows }: Sprite): void => {
  const { marks = [CLAY, CLAY], hand: dark, id } = current()
  const inks = paints()
  const hasOwnTail = ['dog', 'rabbit'].includes(id)
  rows.forEach((row, j) => {
    for (const run of row.matchAll(/([^.])\1*/g)) {
      const letter = run[1]!
      if (hasOwnTail && 'te'.includes(letter)) continue
      d(run.index + x, y + j, run[0].length, 1, letter === 'm' ? id === 'calico' ? CLAY : marks[run.index < row.length / 2 ? 0 : 1]! : inks[letter]!)
    }
  })
  // Patches, for a coat that has them.
  const spots = { hind: [[4, 14, 4, 2], [14, 17, 4, 2]], fours: [[-9, 7, 6, 4], [1, 12, 6, 3]], turned: [[3, 14, 5, 3], [10, 17, 3, 2]] } as const
  if (id === 'calico' && build !== 'old') spots[build].forEach(([a, b, w, h], i) => d(a, b, w, h, marks[1 - i]!))
  if (id === 'dog' && build === 'fours') d(-8, 7, 7, 3, dark)
  // Toes.
  for (const run of rows.at(-1)!.matchAll(/p+/g)) [2, 3.5].forEach(a => d(run.index + x + run[0].length - a, y + rows.length - 0.5, 0.5, 0.5, mix(current().sock ?? dark, '#000000', 0.3)))
}
/** How far down his chin is. */
const CHIN = 12
type Arm = { at: number; n: number; y: number; isRight: boolean; parts: up.Part[] }
let arms: Arm[] = []
let folded: boolean[] = []
let sat = 0
let hadLegs = false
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
  const isUp = step > 0 && way !== 'sit' && !isBird()
  const sprite = !isUp ? undefined : STANDS[build]
  if (sprite?.hasTail !== true || ['dog', 'rabbit'].includes(current().id)) behind?.((a, b, w, down, color) => d(a + (isBird() ? 0 : sprite?.hasTail === true ? (current().id === 'dog' ? -7 : -10) : 3), b - (sprite?.hasTail === true ? (current().id === 'dog' ? 6 : 5) : 0), w, down, color), h + (h >= 13 && h <= 16 ? 2 : 0))
  if (isBird()) {
    // One egg from head to foot.
    d(0, 2, 24, h - 3, CLAY)
    d(1, 1, 22, h - 1, CLAY)
    d(2, 0, 20, h, CLAY)
  } else {
    d(5, CHIN - 2, 14, 2, CLAY)
    const by = step > 0 ? h - 16 : 0
    const at: Draw = (a, b, w, down, color) => d(a, b + by, w, down, color)
    const sits = (): void => (sprite === undefined ? sitting(at) : standing(at, way === 'work' ? sprite.work : sprite.stand))
    if (step > 0) sits()
    else up.within(x - 4, y, x + 28, y + Math.max(h, h > 16 ? 20 : h), sits)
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
    const isHidden = up < 1 && (isBird() || step > 0)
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
  hadLegs = hasLegs
  sat = hasLegs ? tall - 16 : 0
  if (rim !== undefined) up.drawnBy(() => shape(x, y, tall)).forEach(([a, b, w, down]) => up.put(a - 0.5, b - 0.5, w + 1, down + 1, rim))
  shape(x, y, tall)
  step = 0
  // No line between him and his legs.
  if (hasLegs && rim !== undefined && isBird()) from(x, y)(1, tall - 1, 22, 1.5, CLAY)
  paint.head = [x, y]
  if (dressed.hat !== undefined) Object.assign(dressed.hat, { x, y })
  if (up.isBack()) {
    if (behind !== undefined) from(x, y)(11, 6, 2, tall - 7, HAND)
  } else {
    const isWhole = build === 'old' || isBird()
    up.within(x, y - current().tall, x + 24, y + (isWhole ? tall : CHIN), () => front(from(x + paint.turned, y), tall))
    // The shadow of his chin.
    if (!isWhole && tall > CHIN) from(x, y)(4, CHIN, 16, 0.5, mix(current().body, current().hand, 0.8))
  }
  // Wings, folded against his sides.
  folded.forEach(isRight => {
    const d = from(x, y)
    d(isRight ? 21 : 0, 9, 3, tall - 11, HAND)
    d(isRight ? 22 : 0, tall - 2, 2, 1, HAND)
  })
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
  const { foot, rim } = current()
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
}
export const legs = (x: number, y: number): void => {
  if (build === 'old') return [2, 6, 16, 20].forEach(q => up.r(x + q, y - 1, 2, 5, current().foot))
  ;[2, 6, 16, 20].forEach((q, i) => newFoot(i, x + q, y - 1, 5))
  step = 4
}
export const hand = (x: number, y: number): void => {
  const [left, top] = paint.head
  const [across, down] = [x - left, y - paint.shrug - top]
  const { rim, body: coat, hand: dark, sock = dark, shade = mix(coat, dark, 0.55) } = current()
  // The arm it is on, from under his chin.
  if (build !== 'old' && across >= 22 && across <= 30 && down >= 5 && down <= 13) {
    const far = Math.round(across)
    const d = from(left, top)
    if (!isBird()) {
      const isUp = way !== 'sit' && hadLegs
      if (!isUp) up.within(left - 4, top + CHIN + 0.5, left + 28, top + 24, () => sitting((a, b, w, h, color) => d(a, b + sat, w, h, color), true))
    }
    const high = Math.min(CHIN - 1, Math.round(down) + 1)
    if (isBird()) {
      const parts = [[18, CHIN, 7, 3], [23, high, far - 21, 3]] as const
      if (rim !== undefined) parts.forEach(([a, b, w, h]) => d(a - 0.5, b - 0.5, w + 1, h + 1, rim))
      parts.forEach(([a, b, w, h]) => d(a, b, w, h, CLAY))
    } else {
      // Out from under his cheek: the shoulder, then down to the keys.
      const parts = [[15, CHIN + 1, 7, 4], [20, CHIN, 5, 4], [24, high, far - 23, 4]] as const
      if (rim !== undefined) parts.slice(1).forEach(([a, b, w, h]) => d(Math.max(a, 21), b - (a > 23 ? 0.5 : 0), w + 0.5 - Math.max(0, 21 - a), h + 0.5, rim))
      parts.forEach(([a, b, w, h]) => d(a, b, w, h, CLAY))
      parts.forEach(([a, b, w, h], i) => d(a, b + h - 1, w - (i < 2 ? 1 : 0), 1, shade))
    }
  }
  if (build === 'old' || isBird()) return up.r(x, y - paint.shrug, 4, 4, HAND)
  // A paw: round, with toes.
  const p = from(Math.round(x), Math.round(y - paint.shrug))
  if (rim !== undefined) {
    p(-0.5, 0, 5, 4, rim)
    p(0, -0.5, 4, 5, rim)
  }
  p(0, 0.5, 4.5, 3, sock)
  p(0.5, 0, 3.5, 4, sock)
  ;[1.5, 2.5].forEach(a => p(a, 2.5, 0.5, 1.5, mix(sock, '#000000', 0.3)))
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

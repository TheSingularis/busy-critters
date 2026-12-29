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
  const { iris, foot: toe, accent, rim, small, chest, isBird } = current()
  if (color === up.INK && w === 2 && h === 4 && iris !== undefined) up.r(x - 1, y, 4, 4, iris)
  // His toes as he sits, but he has feet of his own.
  if (color === HAND && w === 5 && h === 2 && y >= 46) return current().isBird === true ? up.r(x, y, w, h, toe) : undefined
  if (color !== CLAY) return up.r(x, y, w, h, color)
  if (w === 2 && y === 43 && h <= 5) return foot(x, h)
  if ((w === 1 && h >= 2 && h <= 3) || (w === 2 && h >= 2 && h <= 5 && (h > 2 || y === 43))) return smallFoot(x, y, w, h)
  // The arm on a small one's far side is behind it.
  if (x === 0 && w === 2 && h === 2 && y < 43) return
  if (h <= 2 && w > 2) return up.r(x, y, w, h, accent)
  const isFigure = w >= 10 && w <= 16 && h >= 7
  if (!isFigure) return up.r(x, y, w, h, CLAY)
  // A big head on a smaller body, or the whole of it if there is no room for more.
  const [left, top, chin] = [Math.round(x), Math.round(y), isBird === true ? Math.round(h) - 1 : h >= 10 ? 7 : Math.round(h)]
  const under = Math.round(h) - chin
  if (rim !== undefined) {
    if (under > 0) up.put(left + 0.5, top + chin, w - 1, under + 0.5, rim)
    up.put(left - 0.5, top - 0.5, w + 1, chin + 1, rim)
  }
  up.r(x, y, w, chin, CLAY)
  if (under > 0) up.put(left + 1, top + chin, w - 2, under, CLAY)
  if (under > 1) {
    up.put(left + 1, top + chin, w - 2, 0.5, HAND)
    if (chest !== undefined) up.put(left + w / 2 - 2, top + chin + 0.5, 4, 2, chest)
  }
  small(from(left, top), w)
}
/** Small ones have four thin legs upstream. The outer two become feet, and the others are left out. */
let steps: { parts?: up.Part[]; n: number } = { n: 0 }
const smallFoot = (x: number, y: number, w: number, h: number): void => {
  if (steps.parts !== paint.parts) steps = { parts: paint.parts, n: 0 }
  const i = steps.n++ % 4
  if (i === 1 || i === 2) return
  const { foot, isBird, paw = foot } = current()
  const from = i === 0 ? x : x - 2
  if (isBird !== true) up.r(from, y, w + 2, h - 1, CLAY)
  up.r(from, y + h - 1, w + 2, 1, isBird === true ? foot : paw)
}

/** A colour some of the way to another. */
const mix = (a: string, b: string, much: number): string =>
  `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - much) + parseInt(b.slice(i, i + 2), 16) * much).toString(16).padStart(2, '0')).join('')}`

// ---- His body ----

/** How far under the top of his head his chin is. The rest of him is under that, 8 high, and ends on the floor. */
const CHIN = 12
/**
 * Him on his feet, half turned to his screen, from 2 pixels left of his head and from his chin down. b coat, s shade,
 * c chest, m marking, p paw, and what is on his far side: f a leg, q its paw. There is one with an arm that hangs, and one
 * for when that arm is up or on the keys.
 */
const UP = [
  '......sbbbbbbbcccccbs.......',
  '.....sbbbbbbbbbcccccbs......',
  '....mmmbbbbsbbbbccccbs......',
  '...sbbbbbbbsbbbbscccbs......',
  '...mmmmbbbbssbbppplbbs......',
  '...sbbbbsssssbbpppbbs.......',
  '...ssbbsbbbbbbs.fffs........',
  '....ssspppppppp.qqqqq.......',
] as const
const REACHING = UP.map((row, j) => ['....mmmbbbbbbbbbccccbs......', '...sbbbbbbbbbbbbbcccbs......', '...mmmmbbbbbbbbbblcbbs......', '...sbbbbsssssbbbbbbbs.......'][j - 2] ?? row)
type Rows = readonly string[]

type Arm = { x: number; y: number; isRight: boolean }
/** What came before his body in the picture under way: his arms, how far each foot is up and where they stand, and whether he is at the keys. */
let drawing: { parts?: up.Part[]; arms: Arm[]; feet: number[]; stands?: readonly [x: number, floor: number]; isAtKeys: boolean } = { arms: [], feet: [], isAtKeys: false }
const now = (): typeof drawing => {
  if (drawing.parts !== paint.parts) drawing = { parts: paint.parts, arms: [], feet: [], isAtKeys: false }

  return drawing
}
/** How he was drawn last, for whatever moves his arm after that. */
let last: { core: readonly [x: number, y: number]; by: number; isUp: boolean; arm?: (Arm & { at: number; n: number }) | undefined; isOnFloor: boolean } = { core: [0, 0], by: 0, isUp: false, isOnFloor: false }

export const keys = (x: number, y: number, n: number, gap: number): void => {
  now().isAtKeys = true
  up.keys(x, y, n, gap)
}
const foot = (x: number, h: number): void => {
  const { feet } = now()
  if (feet.length === 0) drawing.stands = [Math.round(x) - 2, 48]
  feet.push(5 - h)
}
export const legs = (x: number, y: number): void => void Object.assign(now(), { feet: [0, 0, 0, 0], stands: [Math.round(x), Math.round(y) + 4] })

const sitting = (d: Draw, feet: readonly number[], isLeftUp: boolean, isRightUp: boolean): void => {
  const { paw, bib } = current()
  d(4, 12, 16, 2, CLAY)
  d(3, 14, 18, 1, CLAY)
  d(2, 15, 20, 5, CLAY)
  d(1, 16, 22, 4, CLAY)
  if (up.isBack()) return
  if (bib !== undefined) d(8, 12, 8, 4, bib)
  if (!isLeftUp) d(7, 13.5, 0.5, 6.5, HAND)
  if (!isLeftUp || !isRightUp) d(11.75, 13.5, 0.5, 6.5, HAND)
  if (!isRightUp) d(16.5, 13.5, 0.5, 6.5, HAND)
  ;[1, 18].forEach(x => d(x, 19, 5, 1, paw ?? HAND))
  if (!isLeftUp) d(7.5, 18 - Math.max(feet[0] ?? 0, feet[1] ?? 0) / 2, 4.25, 2, paw ?? HAND)
  if (!isRightUp) d(12.25, 18 - Math.max(feet[2] ?? 0, feet[3] ?? 0) / 2, 4.25, 2, paw ?? HAND)
}
const standing = (d: Draw, rows: Rows, feet: readonly number[]): void => {
  const { body: coat, hand: dark, paw = dark, chest = coat, marks = CLAY, spots = [], shade = mix(coat, dark, 0.6) } = current()
  const inks: Readonly<Record<string, string>> = { b: CLAY, s: shade, l: mix(chest, coat, 0.4), c: chest, m: marks, p: paw, f: mix(shade, '#000000', 0.12), q: mix(paw, '#000000', 0.18) }
  const lift = { p: Math.max(feet[0] ?? 0, feet[1] ?? 0), q: Math.max(feet[2] ?? 0, feet[3] ?? 0) }
  rows.forEach((row, j) => {
    for (const { 0: { length }, 1: ink = '', index } of row.matchAll(/([^.])\1*/g)) {
      const isFoot = j === rows.length - 1 && (ink === 'p' || ink === 'q')
      const color = up.isBack() && 'clp'.includes(ink) && !isFoot ? CLAY : inks[ink]
      if (color !== undefined) d(index - 2, CHIN + j - (isFoot && lift[ink as 'p' | 'q'] >= 1 ? 1 : 0), length, 1, color)
    }
  })
  if (up.isBack()) return
  spots.forEach(([x, y, w, h, color]) => d(x, y, w, h, color))
  ;[9, 11].forEach(x => d(x, CHIN + 7.5 - (lift.p >= 1 ? 1 : 0), 0.5, 0.5, mix(paw, '#000000', 0.3)))
}
/** All of him under his chin. His neck reaches up to his head if that is `by` higher than when he is at rest. */
const rest = (d: Draw, by: number, isUp: boolean, draw: () => void): void => {
  const { chest, bib } = current()
  if (by > 0) {
    d(5, CHIN - by - 1, 13, by + 1, CLAY)
    const [x, w, color] = isUp ? [12, 5, chest] : [8, 8, bib]
    if (color !== undefined && !up.isBack()) d(x, CHIN - by, w, by, color)
  }
  draw()
}

/** `core` is where he would have his head if he held it straight. All but his head stays with that, also his tail. */
const shape = ([x, y]: readonly [number, number], core: readonly [number, number], h: number, under: (d: Draw) => void): void => {
  const { behind, top, isBird, ears } = current()
  const d = from(x, y)
  if (isBird === true) {
    // One egg from head to foot.
    behind?.(d, h)
    d(0, 2, 24, h - 3, CLAY)
    d(1, 1, 22, h - 1, CLAY)
    d(2, 0, 20, h, CLAY)
    under(d)
  } else {
    behind?.((a, b, w, down, color) => from(...core)(a + 3, b, w, down, color), 18)
    under(from(...core))
    // Ears at the very sides go straight down into his cheeks.
    const high = ears[0]?.[0] === 0 ? 1 : 2
    d(0, high, 24, CHIN - 2 - high, CLAY)
    d(1, 1, 22, CHIN - 2, CLAY)
    d(2, 0, 20, CHIN, CLAY)
  }
  top(d)
}
/** How far in from where upstream has it an arm is, that is so far up. It has to come out from behind ears that hang down. */
const inward = (raised: number): number => Math.max(current().over === undefined ? 0 : -3, 3 - raised * 0.75)
/** Draws an arm so far in and down from where upstream has it. Answers where its pieces are. */
const drawArm = ({ x, y, isRight }: Arm, into: number, down: number): { at: number; n: number } => {
  const [left, top] = [Math.round(x + (isRight ? -into : into)), Math.round(y + down)]
  const { rim, paw = HAND } = current()
  const at = paint.parts.length
  up.r(left, top, 5, 4, CLAY)
  // Upstream moves whatever counts as a sleeve along with the arm, and that is how its paw waves too.
  const { length } = paint.parts
  up.r(left + (isRight ? 1 : 0), top + 3, 4, 2, paw)
  if (rim !== undefined) [top - 0.5, top + 5].forEach(y => up.put(left + (isRight ? 1 : 0), y, 4, 0.5, rim))
  dressed.arm?.(left, top, isRight)
  dressed.sleeve = paint.parts.length - length

  return { at, n: paint.parts.length - at }
}
const RAISED = 1
/** An arm that is up goes beside his cheek, and one that is not under it, or behind his head where nobody sees it. */
const placeOf = (raised: number, isShown: boolean): [into: number, down: number] => {
  // Held a little lower than at rest, it has something in its paw.
  if (raised <= -0.5) return [1, 1]

  return raised >= RAISED || isShown ? [inward(Math.max(0, raised)), Math.max(0, 4 - Math.max(0, raised))] : [9, -4]
}
const birdFeet = (d: Draw, h: number, feet: readonly number[]): void => {
  const { foot: toe } = current()
  ;[5, 14].forEach((x, i) => {
    const by = h + 2 - Math.max(feet[i * 2] ?? 0, feet[i * 2 + 1] ?? 0)
    d(x, by, 5, 1, toe)
    ;[0, 2, 4].forEach(a => d(x + a, by + 1, 1, 1, toe))
  })
  // One that is up is behind his feathers.
  d(1, h - 1, 22, 1, CLAY)
  d(3, h, 18, 2, CLAY)
}
export const body = (at: number, high: number, h = 16): void => {
  const { rim, front, over, isBird = false } = current()
  const [x, y, tall] = [Math.round(at + paint.lean), Math.round(high), Math.round(h)]
  const { arms, feet, isAtKeys, stands } = now()
  const isLid = paint.lid !== undefined
  const isBehind = stands === undefined && !isLid && y < 27
  // Without feet he sits on the floor, or behind a laptop or a keyboard, and only his head moves as he types.
  const [middle, floor] = stands ?? [Math.round(at), isLid ? 40 : isBehind ? 43 : 48]
  const core = [middle, floor - 20] as const
  const by = core[1] - y
  // He gets up to work, to go somewhere, and to jump.
  const isUp = stands !== undefined && (isAtKeys || middle !== 12 || paint.drop <= -2)
  let resting: (typeof last)['arm']
  // His head goes down a little as he breathes, which leaves both his arms as much higher.
  const isBreathing = arms.length === 2 && arms.every(arm => arm.y === arms[0]?.y && y + 8 - arm.y < 1.5)
  const [left = false, right = false] = [false, true].map(isRight => {
    const arm = arms.find(arm => arm.isRight === isRight)
    if (arm === undefined) return false
    const raised = isBreathing ? 0 : y + 8 - arm.y
    const isOut = raised >= RAISED || raised <= -0.5
    const drawn = drawArm(arm, ...placeOf(raised, isBehind))
    if (isRight && !isOut && !isBehind) resting = { ...arm, ...drawn }

    return isOut
  })
  last = { core, by, isUp, arm: resting, isOnFloor: stands === undefined && !isLid && middle === 10 }
  drawing = { arms: [], feet: [], isAtKeys: false }

  const under = (d: Draw): void => {
    if (isBird) return stands === undefined ? undefined : birdFeet(d, tall, feet)
    rest(d, by, isUp, () => (isUp ? standing(d, right ? REACHING : UP, feet) : sitting(d, feet, left, right)))
  }
  if (rim !== undefined) up.drawnBy(() => shape([x, y], core, tall, under)).forEach(([a, b, w, down]) => up.put(a - 0.5, b - 0.5, w + 1, down + 1, rim))
  shape([x, y], core, tall, under)
  paint.head = [x, y]
  if (dressed.hat !== undefined) Object.assign(dressed.hat, { x, y })
  const d = from(x, y)
  if (up.isBack()) {
    if (current().behind !== undefined) d(11, 6, 2, tall - 7, HAND)
  } else {
    up.within(x, y - current().tall, x + 24, y + (isBird ? tall : CHIN), () => front(from(x + paint.turned, y), tall))
    // The shadow of his chin.
    if (!isBird) d(4, CHIN, 16, 0.5, mix(current().body, current().hand, 0.8))
  }
  // Wings, folded against his sides while they aren't up.
  if (isBird) [left, right].forEach((isOut, i) => {
    if (isOut || isBehind) return
    d(i === 0 ? 0 : 21, 9, 3, tall - 11, HAND)
    d(i === 0 ? 0 : 22, tall - 2, 2, 1, HAND)
  })
  over?.(d)
  dressed.body?.(x, y, tall)
}
/** His arms wait for his body, because where they go depends on where his head is. Upstream always draws that next. */
export const stub = (x: number, y: number, isRight = false): void => void now().arms.push({ x: x + paint.lean, y: y - paint.shrug, isRight })
/** Under his chin again, without the front leg, or the wing, that is somewhere else now. */
const without = (): void => {
  const { core, by, isUp } = last
  const [x, y] = paint.head
  if (current().isBird === true) return from(x, y)(21, 9, 3, 6, CLAY)
  const d = from(...core)
  up.within(core[0] - 4, y + CHIN + 0.5, core[0] + 28, core[1] + 20, () => rest(d, by, isUp, () => (isUp ? standing(d, REACHING, []) : sitting(d, [], false, true))))
}
export const hand = (x: number, y: number): void => {
  const { rim, body: coat, hand: dark, paw = dark, shade = mix(coat, dark, 0.6), isBird } = current()
  const [left, top] = paint.head
  const [far, down] = [Math.round(x) - left, Math.round(y - paint.shrug) - top]
  // On keys in front of him: the arm it is on comes out from under his cheek.
  if (last.isUp || last.isOnFloor) {
    const d = from(left, top)
    const high = Math.min(CHIN - 1, down + 1)
    // His shoulder stays with the rest of him, and his elbow is wherever it takes to get from there to the keys.
    const [ahead, by] = [last.core[0] - left, last.core[1] - top]
    const elbow = Math.min(CHIN + by, high + 2)
    if (last.isOnFloor) without()
    const arm = isBird === true ? ([[18, CHIN, 7, 3], [23, high, far - 21, 3]] as const) : ([[15 + ahead, CHIN + 0.5 + by, 7, 4.5], [20 + ahead, elbow, 5 - ahead, CHIN + 4 + by - elbow], [24, high, far - 23, 4]] as const)
    if (rim !== undefined) arm.slice(isBird === true ? 0 : 1).forEach(([a, b, w, h]) => {
      const from = Math.max(isBird === true ? 0 : 21, a - 0.5)
      d(from, b - (a > 22 ? 0.5 : 0), a + w + 0.5 - from, h + (a > 22 ? 1 : 0.5), rim)
    })
    arm.forEach(([a, b, w, h]) => d(a, b, w, h, CLAY))
    if (isBird !== true) arm.forEach(([a, b, w, h], i) => d(a, b + h - 1, w - (i < 2 ? 1 : 0), 1, shade))
  }
  if (isBird === true) return up.r(x, y - paint.shrug, 4, 4, HAND)
  // A paw, with toes.
  const p = from(Math.round(x), Math.round(y - paint.shrug))
  if (rim !== undefined) {
    p(-0.5, 0, 5, 4, rim)
    p(0, -0.5, 4, 5, rim)
  }
  p(0, 0.5, 4, 3, paw)
  p(0.5, 0, 3, 4, paw)
  ;[1.25, 2.25].forEach(a => p(a, 2.5, 0.5, 1.5, mix(paw, '#000000', 0.3)))
}

/** An arm that has just gone up from where it was out of sight comes out beside his cheek. `length` is what there was before his eyes. */
const wave = (arm: NonNullable<(typeof last)['arm']>, was: number, length: number): void => {
  const { at, n, y } = arm
  const raised = was - (paint.parts[at]?.[1] ?? was)
  if (raised < RAISED) return
  const others = paint.parts.splice(at)
  drawArm({ ...arm, y: y - raised }, ...placeOf(raised, true))
  paint.parts.push(...others.slice(n, length - at))
  without()
  paint.parts.push(...others.slice(length - at))
}

/** How often there was a nose: an answer to a click draws the eyes from inside these, and then there is one already. */
let noses = 0
export const eyes = (ahead: number, high: number, look: up.Look, apart = 12): void => {
  const { iris, lid, nose } = current()
  const before = noses
  const { length } = paint.parts
  const { arm } = last
  const was = arm === undefined ? undefined : paint.parts[arm.at]?.[1]
  up.eyes(ahead, high, look, apart)
  // Whoever was clicked waves: upstream has lifted his arm by now.
  if (arm !== undefined && was !== undefined) wave(arm, was, length)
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

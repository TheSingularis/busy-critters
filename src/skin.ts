/**
 * The characters, as upstream sees them. The build gives this file to every upstream module that asks for `./pixels`, so
 * upstream's own scenes, idles and arrivals draw whoever was picked. Everything not redefined here is upstream's.
 */
import * as up from 'upstream/pixels'
import { current } from './characters'
import type { Draw } from './characters'
import { fit, isDrawingCloth } from './fit'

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
export const put = (x: number, y: number, w: number, h: number, color: string): void => up.put(x, y, w, h, color === CLAY && !isDrawingCloth() ? current().accent : color)
/**
 * Upstream draws its small figures in place, as one plain rectangle each, and gives their legs the body's colour. All of
 * them are told by their size here, so that new small figures upstream become this character as well.
 */
export const r = (x: number, y: number, w: number, h: number, color: string): void => {
  if (isDrawingCloth()) return up.r(x, y, w, h, color)
  const { iris, lid, foot: toe, accent, rim, small, chest, isBird } = current()
  if (color === up.INK && isEye(x, y, w, h)) {
    if (h === 1) up.r(x, y, w, h, lid ?? color)
    else {
      if (iris !== undefined) up.r(x - 1, y, 4, h, iris)
      up.r(x, y, w, h, color)
    }
    return lateNose()
  }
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
 * c chest, m marking, p paw, and what is on his far side: f a leg, q its paw. There is one with an arm that hangs, one
 * for when both arms are up, which leaves only his back feet under him, and one for when the arm on his far side is up or
 * on the keys. There he stands on the near one, well behind where the other comes out, so that nobody takes them for one.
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
const BARE = [...UP.slice(0, 2), '....mmmbbbbbbbbbccccbs......', '...sbbbbbbbbbbbbbcccbs......', '...mmmmbbbbbbbbbblcbbs......', '...sbbbbsssssbbbbbbbs.......']
const BOTH_UP = [...BARE, '...ssbbsbbbbbbssss..........', '....ssspppppppp.qqq.........']
const REACHING = [...BARE.slice(0, 3), '...sbbbbbbbsbbbbscccbs......', '...mmmmbbbbsbbbbsblbs.......', '...sbbbbsssbbbbbsbbs........', '...ssbbsbbb.bbbbsss.........', '....sspppp..ppppp...........']
type Rows = readonly string[]

type Arm = { x: number; y: number; isRight: boolean }
/** What came before his body in the picture under way: his arms, how far each foot is up and where they stand, and whether he is at the keys. */
let drawing: { parts?: up.Part[]; arms: Arm[]; feet: number[]; stands?: readonly [x: number, floor: number]; isAtKeys: boolean } = { arms: [], feet: [], isAtKeys: false }
const now = (): typeof drawing => {
  if (drawing.parts !== paint.parts) drawing = { parts: paint.parts, arms: [], feet: [], isAtKeys: false }

  return drawing
}
/** Which parts of the picture something is. */
type Place = { at: number; n: number }
/** Sitting with nothing in front of him: which of his front legs are up, the arms that shows as, and what there was of the picture then. */
type Sitting = { up: [left: boolean, right: boolean]; arms: [left?: Place | undefined, right?: Place | undefined]; end: number; drop: number }
/** How he was drawn last, for whatever moves his arm after that. */
let last: { core: readonly [x: number, y: number]; by: number; isUp: boolean; arm?: (Arm & { at: number; n: number }) | undefined; isOnFloor: boolean; isBehind: boolean; sits?: Sitting | undefined } = { core: [0, 0], by: 0, isUp: false, isOnFloor: false, isBehind: false }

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

/** Two short lines between the toes of a paw. */
const toes = (d: Draw, x: number, y: number, long = 0.5): void => {
  const { hand: dark, paw = dark } = current()
  ;[0, 1.25].forEach(a => d(x + a, y, 0.5, long, mix(paw, '#000000', 0.3)))
}
const sitting = (d: Draw, feet: readonly number[], isLeftUp: boolean, isRightUp: boolean): void => {
  const { paw = HAND, chest, marks, spots } = current()
  // Slim at the shoulders, and wider where his back legs are folded.
  d(6, 12, 12, 8, CLAY)
  d(5, 14, 14, 6, CLAY)
  d(4, 16, 16, 4, CLAY)
  d(3, 17, 18, 3, CLAY)
  if (up.isBack()) return fit.chest?.(last.core, false)
  if (marks !== undefined) [16, 18].forEach((y, i) => {
    d(4 - i, y, 3, 1, marks)
    d(17 + i, y, 3, 1, marks)
  })
  spots?.sits.forEach(([x, y, w, h, color]) => d(x, y, w, h, color))
  if (chest !== undefined) [[8, 8], [8, 8], [9, 6], [10, 4]].forEach(([x = 0, w = 0], i) => d(x, CHIN + i, w, 1, chest))
  if (!isLeftUp) d(7.5, 14.5, 0.5, 5.5, HAND)
  if (!isLeftUp || !isRightUp) d(11.75, 16.5, 0.5, 3.5, HAND)
  if (!isRightUp) d(16, 14.5, 0.5, 5.5, HAND)
  fit.chest?.(last.core, false)
  ;[3, 17].forEach(x => d(x, 19, 4, 1, paw))
  ;[isLeftUp, isRightUp].forEach((isUp, i) => {
    if (isUp) return
    const [x, y] = [i === 0 ? 8 : 12.25, 18 - Math.max(feet[i * 2] ?? 0, feet[i * 2 + 1] ?? 0) / 2]
    d(x, y, 3.75, 2, paw)
    toes(d, x + 1, y + 1.5)
  })
}
const standing = (d: Draw, rows: Rows, feet: readonly number[]): void => {
  const { body: coat, hand: dark, paw = dark, chest = coat, marks = CLAY, spots, shade = mix(coat, dark, 0.6) } = current()
  const inks: Readonly<Record<string, string>> = { b: CLAY, s: shade, l: mix(chest, coat, 0.4), c: chest, m: marks, p: paw, f: mix(shade, '#000000', 0.12), q: mix(paw, '#000000', 0.18) }
  const lift = { p: Math.max(feet[0] ?? 0, feet[1] ?? 0), q: Math.max(feet[2] ?? 0, feet[3] ?? 0) }
  rows.forEach((row, j) => {
    for (const { 0: { length }, 1: ink = '', index } of row.matchAll(/([^.])\1*/g)) {
      const isFoot = j === rows.length - 1 && (ink === 'p' || ink === 'q')
      const color = up.isBack() && 'clp'.includes(ink) && !isFoot ? CLAY : inks[ink]
      if (color !== undefined) d(index - 2, CHIN + j - (isFoot && lift[ink as 'p' | 'q'] >= 1 ? 1 : 0), length, 1, color)
    }
  })
  if (up.isBack()) return fit.chest?.(last.core, true)
  spots?.stands.forEach(([x, y, w, h, color]) => d(x, y, w, h, color))
  if (fit.chest !== undefined) {
    fit.chest(last.core, true)
    // The paw of the arm that hangs is in front of what he has on.
    if (rows === UP && fit.isWide !== true) [[11, 16, 4], [10, 17, 3]].forEach(([x = 0, y = 0, w = 0]) => d(x, y, w, 1, paw))
  }
  toes(d, rows === REACHING ? 11.5 : 9.5, CHIN + 7.5 - (lift.p >= 1 ? 1 : 0))
}
/** All of him under his chin. His neck reaches up to his head if that is `by` higher than when he is at rest. */
const rest = (d: Draw, by: number, isUp: boolean, draw: () => void): void => {
  const { chest } = current()
  if (by > 0) {
    d(isUp ? 5 : 6, CHIN - by - 1, isUp ? 13 : 12, by + 1, CLAY)
    const [x, w] = isUp ? [12, 5] : [8, 8]
    if (chest !== undefined && !up.isBack()) d(x, CHIN - by, w, by, chest)
  }
  draw()
}

/**
 * `core` is where he would have his head if he held it straight. All but his head stays with that, also his tail. `arms`
 * draws the ones that go in front of that tail.
 */
const shape = ([x, y]: readonly [number, number], core: readonly [number, number], h: number, under: (d: Draw) => void, arms?: () => void): void => {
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
    fit.back?.(core, last.isUp)
    arms?.()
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
const drawArm = ({ x, y, isRight }: Arm, into: number, down: number, hasPaw = true, more = 0): { at: number; n: number } => {
  const [left, top] = [Math.round(x + (isRight ? -into : into)), Math.round(y + down)]
  const { rim, paw = HAND } = current()
  const at = paint.parts.length
  up.r(left - (isRight ? more : 0), top, 5 + more, 4, CLAY)
  // Upstream moves whatever counts as a sleeve along with the arm, and that is how its paw waves too.
  const { length } = paint.parts
  if (hasPaw) up.r(left + (isRight ? 1 : 0), top + 3, 4, 2, paw)
  if (rim !== undefined) [top - 0.5, top + (hasPaw ? 5 : 4)].forEach(y => up.put(left + (isRight ? 1 - more : 0), y, 4 + more, 0.5, rim))
  if (fit.sleeve !== undefined) {
    const [color, cuff] = fit.sleeve
    const [a, w] = [left - (isRight ? more : 0), 5 + more]
    if (color === up.PAPER) up.put(a - 0.5, top - 0.5, w + 1, 4, up.LINE)
    up.put(a, top, w, 3, color)
    if (cuff !== color) up.put(isRight ? left + 1 : left, top + 2, 4, 1, cuff)
  }
  dressed.arm?.(left, top, isRight)
  dressed.sleeve = paint.parts.length - length

  return { at, n: paint.parts.length - at }
}
const RAISED = 1
/** How much longer an arm is as he sits, since it has to get to a slimmer body. That is behind him, so it can be too long, but an arm that is up beside his head would show over it. */
const SHOULDER = 4
/** How far his paws come off a keyboard he is behind, at most. Any higher and his arms are beside his cheeks. */
const LIFTS = 1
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
  // At the laptop one paw is always on the keys.
  const isTyping = isAtKeys && stands !== undefined && floor === 48
  // As he hops on the keys or shrugs beside them, his arms stay down: next to his cheeks they look like a part of those.
  const isOnFloor = stands === undefined && !isLid && middle === 10
  // Birds do flap as they hop, but not with the wing they type with.
  const isAtDesk = (isBird ? isTyping : isAtKeys) || isOnFloor
  let resting: (typeof last)['arm']
  // His head goes down a little as he breathes, which leaves both his arms as much higher.
  const isBreathing = arms.length === 2 && arms.every(arm => arm.y === arms[0]?.y && y + 8 - arm.y < 1.5)
  const inFront: (() => void)[] = []
  const shown: Sitting['arms'] = []
  const [left = false, right = false] = [false, true].map(isRight => {
    const arm = arms.find(arm => arm.isRight === isRight)
    if (arm === undefined) return false
    const up = isBreathing || isAtDesk ? 0 : y + 8 - arm.y
    const raised = isBehind ? Math.min(LIFTS / 2, up) : up
    const isOut = raised >= RAISED || raised <= -0.5
    const put = (): { at: number; n: number } => drawArm(isBehind && raised < up ? { ...arm, y: y + 8 - raised } : arm, ...placeOf(raised, isBehind), !isBehind, isBird || isUp || raised > 4 ? 0 : SHOULDER)
    if (isBehind && !isBird) inFront.push(put)
    else {
      const drawn = put()
      shown[isRight ? 1 : 0] = drawn
      if (isRight && !isOut && !isBehind) resting = { ...arm, ...drawn }
    }

    // Behind a keyboard both are on the keys, with paws that come later, and neither is under him.
    return isOut || isBehind || (isRight && isTyping)
  })
  face = { at: [x, y], turned: paint.turned, isDone: false }
  last = { core, by, isUp, arm: resting, isOnFloor, isBehind }
  drawing = { arms: [], feet: [], isAtKeys: false }

  const under = (d: Draw): void => {
    if (isBird) return stands === undefined ? undefined : birdFeet(d, tall, feet)
    rest(d, by, isUp, () => (isUp ? standing(d, left && right ? BOTH_UP : right ? REACHING : UP, feet) : sitting(d, feet, left, right)))
  }
  if (rim !== undefined) up.drawnBy(() => shape([x, y], core, tall, under)).forEach(([a, b, w, down]) => up.put(a - 0.5, b - 0.5, w + 1, down + 1, rim))
  shape([x, y], core, tall, under, () => inFront.forEach(put => put()))
  paint.head = [x, y]
  if (!isUp && !isOnFloor && !isBehind && !isLid && !isBird) last.sits = { up: [left, right], arms: shown, end: paint.parts.length, drop: paint.drop }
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
    if (isOut) return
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
  if (current().isBird === true) return from(x, y)(21, 9, 3, fit.sleeve === undefined ? 6 : 1, CLAY)
  const d = from(...core)
  up.within(core[0] - 4, y + CHIN + 0.5, core[0] + 28, core[1] + 20, () => {
    rest(d, by, isUp, () => (isUp ? standing(d, REACHING, []) : sitting(d, [], false, true)))
    fit.chin?.()
  })
}

// ---- His face ----

/** Where his face is, how far it has gone round to one side, and whether his nose and mouth are on it yet. */
let face = { at: [0, 0] as readonly [number, number], turned: 0, isDone: true }
/** Some scenes draw his eyes by themselves: heavy ones with his cocoa, and ones that slide round as he turns. */
const isEye = (x: number, y: number, w: number, h: number): boolean => {
  const [left, top] = face.at
  const at = x - left - face.turned + (w === 4 ? 1 : 0)
  const isOne = (w === 2 && (h === 4 || h === 2)) || (w === 4 && h === 1)
  return isOne && [4, 18].some(eye => Math.abs(at - eye) <= 1) && Math.abs(y - top - (h === 4 ? 4 : 6)) <= 1
}
/** His nose and mouth, by the middle between his eyes, or what is left to see of them. */
const noseAt = (x: number, y: number): void => {
  const { noseFrom } = fit
  if (noseFrom === undefined) current().nose(from(x, y))
  else up.within(x - 20, y + noseFrom, x + 20, y + 20, () => current().nose(from(x, y)))
}
/** The nose and mouth that go with those. */
const lateNose = (): void => {
  if (face.isDone) return
  face.isDone = true
  const [left, top] = face.at
  up.within(left, top, left + 24, top + CHIN + 1, () => noseAt(left + face.turned + 12, top + 4))
}

/** A sleeve, and its lower edge in the shade. */
const sleeve = (): [string, string] => {
  const [color] = fit.sleeve ?? [CLAY]
  return [color, mix(inkOf(color), '#000000', 0.15)]
}
/** The thin line around an arm. A white sleeve always has one. */
const edgeOf = (): string | undefined => current().rim ?? (fit.sleeve?.[0] === up.PAPER ? up.LINE : undefined)
/** The arm to a paw that is so far from the left of his head, and so far under the top of it. All of it is below his chin. */
const reach = (d: Draw, far: number, down: number): void => {
  const { body: coat, hand: dark, shade = mix(coat, dark, 0.6) } = current()
  const rim = edgeOf()
  const { core, by, isUp } = last
  const ahead = core[0] - paint.head[0]
  const top = CHIN + 0.5
  const shoulder = [16 + ahead, top, 6 - ahead, isUp ? 3 : 3.5 + Math.max(0, by)] as const
  const arm = [[21, top, far - 20, 3], [25, down + 2, far - 24, 3]] as const
  if (rim !== undefined) arm.forEach(([x, y, w, h]) => d(x, y, w + 0.5, h + 0.5, rim))
  if (rim !== undefined) d(23, top - 0.5, far - 22, 0.5, rim)
  // The one on his far side is darker, as his far legs are.
  const [light, low] = fit.sleeve !== undefined ? sleeve() : isUp ? [shade, mix(shade, '#000000', 0.12)] : [CLAY, shade]
  ;[shoulder, ...arm].forEach(([x, y, w, h]) => d(x, y, w, h, light))
  d(shoulder[0], top + shoulder[3] - 1, shoulder[2] - 1, 1, low)
  d(20, top + 2, far - 19, 1, low)
  if (isUp) {
    // Turned to the screen he reaches with the arm on his far side, so the rest of him is in front of it.
    const torso = (): void => rest(from(...core), by, true, () => standing(from(...core), REACHING, []))
    const [left, chin] = [core[0] - 4, paint.head[1] + top]
    up.within(left, chin, left + 32, core[1] + 20, () => {
      if (rim !== undefined) up.drawnBy(torso).forEach(([x, y, w, h]) => x + w > core[0] + 15 && up.put(x + w, y, 0.5, h, rim))
      torso()
      fit.chin?.()
    })
  } else d(shoulder[0], top + 0.5, 0.5, shoulder[3] - 1, HAND)
  // The shadow of his cheek.
  if (fit.chin === undefined) d(16, CHIN, 7, 0.5, mix(coat, dark, 0.8))
}

/** The leg that a paw with something in it belongs to comes off the floor, and bends to where that paw is. That is behind what he holds. */
const holds = (sits: Sitting, far: number, down: number): void => {
  const { body: coat, hand: dark, shade = mix(coat, dark, 0.6) } = current()
  const rim = edgeOf()
  const side = far + 2 < CHIN ? 0 : 1
  const { up: legs, arms } = sits
  // One arm is enough: the one that ends at that paw.
  const other = arms[side]
  if (other !== undefined) {
    paint.parts.splice(other.at, other.n)
    sits.end -= other.n
    arms[side] = undefined
    const rest = arms[1 - side]
    if (rest !== undefined && rest.at > other.at) rest.at -= other.n
  }
  const { core, by } = last
  const { drop } = paint
  const later = paint.parts.splice(sits.end)
  paint.drop = sits.drop
  if (!legs[side]) {
    legs[side] = true
    up.within(core[0] - 4, paint.head[1] + CHIN + 0.5, core[0] + 28, core[1] + 20, () => {
      rest(from(...core), by, false, () => sitting(from(...core), [], ...legs))
      fit.chin?.()
    })
  }
  const low = CHIN + 1
  const at = down + drop - sits.drop
  // Not before the paw is up from the floor.
  if (at < low + 4) {
    const d = from(...paint.head)
    const [a, b] = side === 0 ? [far + 0.5, 8] : [16, far + 3.5]
    const parts = [[a, low, b - a, 3], [far + 0.5, Math.min(low, at + 2), 3, Math.max(0, low - at)]] as const
    if (rim !== undefined) parts.forEach(([x, y, w, h]) => h > 0 && d(x - 0.5, y, w + 1, h + 0.5, rim))
    const [light, dim] = fit.sleeve === undefined ? [CLAY, shade] : sleeve()
    parts.forEach(([x, y, w, h]) => h > 0 && d(x, y, w, h, light))
    d(a, low + 2, b - a, 1, dim)
  }
  paint.drop = drop
  sits.end = paint.parts.length
  paint.parts.push(...later)
}

export const hand = (x: number, y: number): void => {
  const { rim, hand: dark, paw = dark, isBird } = current()
  const [left, top] = paint.head
  const far = Math.round(x) - left
  const isOnKeys = last.isUp || last.isOnFloor
  const isBehind = !isOnKeys && last.isBehind
  let down = Math.round(y - (isBehind ? Math.min(LIFTS, paint.shrug) : isBird === true && isOnKeys ? 0 : paint.shrug)) - top
  const d = from(left, top)
  if (isBird === true) {
    if (isOnKeys) {
      const wing = [[18, CHIN, 7, 3], [23, Math.min(CHIN - 1, down + 1), far - 21, 3]] as const
      const edge = edgeOf()
      if (edge !== undefined) wing.forEach(([a, b, w, h]) => d(a - 0.5, b - 0.5, w + 1, h + 1, edge))
      wing.forEach(([a, b, w, h]) => d(a, b, w, h, fit.sleeve?.[0] ?? CLAY))
    }

    return up.r(x, top + down, 4, 4, HAND)
  }
  if (isOnKeys) {
    // Any higher and it would be beside his cheek, and look like a part of it.
    down = Math.max(9, down)
    if (last.isOnFloor) without()
    reach(d, far, down)
  }
  if (last.sits !== undefined) holds(last.sits, far, down)
  // A paw, with toes.
  const p = from(left + far, top + down)
  if (rim !== undefined) {
    p(-0.5, 0, 5, 4, rim)
    p(0, -0.5, 4, 5, rim)
  }
  p(0, 0.5, 4, 3, paw)
  p(0.5, 0, 3, 4, paw)
  toes(p, 1, 2.5, 1.5)
}

/** An arm that has just gone up from where it was out of sight comes out beside his cheek. `length` is what there was before his eyes. */
const wave = (arm: NonNullable<(typeof last)['arm']>, was: number, length: number): void => {
  const { at, n, y } = arm
  const raised = was - (paint.parts[at]?.[1] ?? was)
  if (raised < RAISED) return
  const others = paint.parts.splice(at)
  const drawn = drawArm({ ...arm, y: y - raised }, ...placeOf(raised, true))
  paint.parts.push(...others.slice(n, length - at))
  without()
  if (last.sits !== undefined) Object.assign(last.sits, { up: [last.sits.up[0], true], arms: [last.sits.arms[0], drawn], end: paint.parts.length })
  paint.parts.push(...others.slice(length - at))
}

/** How often there was a nose: an answer to a click draws the eyes from inside these, and then there is one already. */
let noses = 0
export const eyes = (ahead: number, high: number, look: up.Look, apart = 12): void => {
  const { iris, lid } = current()
  const before = noses
  const { length } = paint.parts
  const { arm } = last
  const was = arm === undefined ? undefined : paint.parts[arm.at]?.[1]
  up.eyes(ahead, high, look, apart)
  // Whoever was clicked waves: upstream has lifted his arm by now.
  if (arm !== undefined && was !== undefined) wave(arm, was, length)
  if (noses !== before) return
  noses += 1
  face.isDone = true
  const isOpen = look === 'open' && !paint.isBlinking
  if (isOpen ? iris !== undefined : lid !== undefined) {
    const drawn = paint.parts.splice(length)
    if (isOpen && iris !== undefined) [ahead, ahead + apart].forEach(x => up.r(Math.round(x) - 1, high, 4, 4, iris))
    paint.parts.push(...drawn.map(([x, y, w, h, color]): up.Part => [x, y, w, h, isOpen || lid === undefined || color !== up.INK ? color : lid]))
  }
  noseAt(Math.round(ahead + apart / 2) + 1, Math.round(high))
}

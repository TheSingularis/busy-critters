/**
 * Upstream's wardrobe on the bodies from `skin.ts`. Hats and glasses fit as they are, because the heads are as wide as
 * upstream's. Birds are one round body, and wear the rest as upstream's character does. The others have a chin, and a
 * slim chest under it, so their clothes start lower and are cut to that.
 */
import type { Look } from 'upstream-types'
import { ACCESSORIES, lineAround, lined } from 'upstream/costumes'
import { drawnBy, dressed, isBack, LINE, paint, PALE, PAPER, put, RED, within } from 'upstream/pixels'
import * as up from 'upstream/wardrobe'
import { current } from './characters'
import { asCloth, setFit } from './fit'
import type { Core, Fit } from './fit'

export * from 'upstream/wardrobe'

type Garment = (typeof up.WARDROBE.clothes)[string]
type Extra = (typeof up.WARDROBE.accessory)[string]
const own = <T,>(shelf: Readonly<Record<string, T>>, name = ''): T | undefined => (Object.hasOwn(shelf, name) ? shelf[name] : undefined)
type Body = (x: number, y: number, h: number) => void

/** How far under the top of the head the chin is, how far upstream's collar is, and where clothes end above the paws. */
const CHIN = 12
const COLLAR = 10
const HEM = 18
/** From where to where his chest goes, a row at a time from his chin down: as he sits, and half turned to his screen. His back legs stay bare. */
const SITS = [[6, 18], [6, 18], [5, 19], [5, 19], [5, 19], [5, 19]] as const
const STANDS = [[4, 19], [3, 19], [3, 19], [9, 19], [9, 18], [11, 18]] as const
/** How far his front is round to the side then. */
const ASIDE = 3

/** Clothes that are wider than he is, which he is inside of. */
const WIDE = new Set(['box', 'ring', 'ghost'])
/** Puffy ones, which stand out a little. */
const PUFFY = new Set(['fleece', 'snowman'])
const CAPES: Readonly<Record<string, string>> = { robe: PAPER, hero: RED }
/** Those with something over his head. */
const HOODS = new Set(['penguin', 'duckling'])
/** What is around his neck, or hangs from it, and how much lower that is under a chin. The first rows of the long ones are behind it. */
const NECK: Readonly<Record<string, number>> = { scarf: 3, bowTie: 3, bandana: 3, bell: 3, tie: 1, medal: 1, badge: 1, stethoscope: 1 }
export const isAllOver = (name = ''): boolean => HOODS.has(name) || name === 'ghost'
export const isAtNeck = (name = ''): boolean => Object.hasOwn(NECK, name)
/** What is on his nose, and how far under his eyes that ends. */
const ON_NOSE: Readonly<Record<string, number>> = { redNose: 7, snout: 9, beak: 8, surgical: 20 }
const WINGS = new Set(['wings', 'bat'])

/** What is so far to the side of some clothes that it would be cut off: from where to where it is, and how much nearer to the middle it goes. */
const ASIDES: Readonly<Record<string, readonly [from: number, to: number, by: number]>> = { sheriff: [18, 23, 5], varsity: [16, 20, 3] }

const turnedBy = (by: number, draw: () => void): void => {
  const { turned } = paint
  if (!isBack()) paint.turned = turned + by
  draw()
  paint.turned = turned
}
/** Draws only what is on his chest, or so much beside it. */
const onChest = ([x, y]: Core, isUp: boolean, beside: number, draw: () => void): void => {
  const rows = isUp ? STANDS : SITS
  let from = 0
  rows.forEach((row, i) => {
    const next = rows[i + 1]
    if (next !== undefined && next[0] === row[0] && next[1] === row[1]) return
    within(x + row[0] - beside, y + CHIN + from, x + row[1] + beside, y + CHIN + i + 1, draw)
    from = i + 1
  })
}
const clothesOn = (name: string, body: Body, core: Core, isUp: boolean): void => {
  const [x, y] = core
  const draw = (): void => turnedBy(isUp ? ASIDE : 0, () => body(x, y + CHIN - COLLAR, HEM - CHIN + COLLAR))
  if (name === 'ghost') return body(x, y, isUp ? 16 : 17)
  if (WIDE.has(name)) return draw()
  if (PUFFY.has(name)) onChest(core, isUp, 1.5, () => put(x - 4, y + CHIN, 32, 8, LINE))
  onChest(core, isUp, PUFFY.has(name) ? 1 : 0, draw)
  const aside = own(ASIDES, name)
  if (aside === undefined || isBack()) return
  const [from, to, less] = aside
  const at = isUp ? x + ASIDE - 2 - less : x - less
  within(at + from, y + CHIN + 1, at + to, y + HEM, () => body(at, y + CHIN - COLLAR, HEM - CHIN + COLLAR))
}
const cape = ([x, y]: Core, isUp: boolean, hem: string): void => {
  const [left, right] = isUp ? [2, 19] : [5, 19]
  ;[0, 1, 2, 3].forEach(i => {
    const [a, b] = [x + left - i - 1, x + right + (isUp ? 0 : i + 1)]
    put(a, y + CHIN + i * 1.5, b - a, 7 - i * 1.5, RED)
    if (i === 3) put(a, y + CHIN + 6, b - a, 1, hem)
  })
}
const neckOn = (name: string, body: Body, [x, y]: Core, isUp: boolean): void =>
  within(x + (isUp ? 4 : 3), y + CHIN, x + (isUp ? 22 : 21), y + HEM + 1, () => turnedBy(isUp ? ASIDE : 0, () => body(x, y + (NECK[name] ?? 0), 16)))
/** Wings are on his back, so they come out from behind his chest and not from behind his cheeks. */
const wingsOn = (body: Body, [x, y]: Core, isUp: boolean): void => {
  const pieces = drawnBy(() => body(0, 0, 16))
  pieces.forEach(([a, b, w, h, color]) => put(x + a + (a < 12 ? (isUp ? 3 : 4) : -4), y + b + 8, w, h, color))
}

const isBird = (): boolean => current().isBird === true
/** Clothes as a bird wears them, all the way down but no wider than it is there. */
const birdWears = (name: string, body: Body): Body => (x, y, h) => {
  if (WIDE.has(name) || PUFFY.has(name) || name in CAPES || name === 'gift') return body(x, y, h)
  within(x - 2, 0, x + 26, y + h - 1, () => body(x, y, h))
  within(x + 1, y + h - 1, x + 23, y + h, () => body(x, y, h))
}
/** What comes over his head. The rest of it is drawn with his chest. */
const hoodOn = (name: string, body: Body): Body => (x, y, h) => {
  if (name === 'ghost') return within(x - 4, -100, x + 28, y + CHIN + 1, () => body(x, y, h + 2))
  if (!HOODS.has(name)) return
  within(x - 4, -100, x + 28, y + 3, () => body(x, y, h))
  within(x - 4, y + 3, x + 28, y + CHIN, () => body(x, y + 2, h))
}
const garmentFor = (name: string, { body, arm: _, ...rest }: Garment): Garment => ({
  ...rest,
  body: (x, y, h) => asCloth(() => (isBird() ? birdWears(name, body) : hoodOn(name, body))(x, y, h)),
})
/** A bird on his head, or on whatever he has there, as there is no room on his shoulder. */
const perched = (over: NonNullable<Extra['over']>, x: number, y: number): void => {
  const top = y - (dressed.hat?.over(10, 14) ?? 0)
  over(x + 13, y, top)
}
const extraFor = (name: string, extra: Extra): Extra => {
  const { body, face, over } = extra

  return {
    ...extra,
    ...(face && { face: (left: number, y: number, gap: number) => asCloth(() => face(left, y, gap)) }),
    ...(over && { over: (x: number, y: number, floor: number) => asCloth(() => (name === 'bird' ? perched(over, x, y) : over(x, y, floor))) }),
    ...(body && {
      body: (x: number, y: number, h: number) => {
        if (isBird()) return asCloth(() => body(x, y, h))
        if (name in NECK || WINGS.has(name)) return
        // The lower string of a face mask goes round under his chin.
        within(x - 4, -100, x + 28, name === 'surgical' ? y + CHIN : 100, () => asCloth(() => body(x, y, h)))
      },
    }),
  }
}
// Those of the small ones stay as they are, so these are copies.
const [CLOTHES, EXTRAS] = [{ ...up.WARDROBE.clothes }, { ...ACCESSORIES }]
Object.assign(up.WARDROBE, {
  clothes: Object.fromEntries(Object.entries(CLOTHES).map(([name, garment]) => [name, garmentFor(name, garment)])),
  accessory: Object.fromEntries(Object.entries(EXTRAS).map(([name, extra]) => [name, extraFor(name, extra)])),
})

/** The colours of a sleeve: the one there is most of, and the one at its end. */
const sleeveOf = ({ arm }: Garment): Fit['sleeve'] => {
  if (arm === undefined) return undefined
  const pieces = drawnBy(() => asCloth(() => arm(0, 0, true)))
  const main = pieces.findLast(([, , w, h]) => w >= 2 && h >= 3)?.[4] ?? LINE

  return [main, pieces.findLast(([, , w, h]) => w === 1 && h === 4)?.[4] ?? main]
}
const fitOf = ({ clothes = '', accessory = '', hat }: Look): Fit => {
  const [garment, extra] = [own(CLOTHES, clothes), own(EXTRAS, accessory)]
  const sleeve = garment && sleeveOf(garment)
  const noseFrom = own(ON_NOSE, accessory)
  const both = { ...(sleeve && { sleeve }), ...(noseFrom !== undefined && { noseFrom }) }
  if (isBird() || (garment === undefined && extra === undefined)) return both
  const { body } = extra ?? {}
  // It is as dark as the black cat.
  const line = lineAround(accessory, clothes, hat) ?? (accessory === 'stethoscope' && current().id === 'black' ? PALE : undefined)
  const hem = own(CAPES, clothes)

  return {
    ...both,
    back: (core, isUp) => asCloth(() => {
      if (hem !== undefined) cape(core, isUp, hem)
      if (body !== undefined && WINGS.has(accessory)) wingsOn(body, core, isUp)
    }),
    chest: (core, isUp) => asCloth(() => {
      if (garment !== undefined) clothesOn(clothes, garment.body, core, isUp)
      if (body !== undefined && accessory in NECK) lined(() => neckOn(accessory, body, core, isUp), line)
    }),
    isWide: WIDE.has(clothes),
    ...(clothes === 'ghost' && { chin: () => asCloth(() => garment?.body(paint.head[0], paint.head[1], 18)) }),
    ...(accessory === 'beard' && body !== undefined && { chin: () => asCloth(() => body(paint.head[0], paint.head[1], 16)) }),
  }
}

/** What stands up above his head besides a hat: how far, and whether that is from the top of his hat. */
const HIGH: Readonly<Record<string, readonly [tall: number, isOnHat: boolean]>> = { bird: [7, true], snorkel: [6, false] }
/** Upstream keeps his eyes and his mouth above his collar. Under a chin that is out of their way. */
const freeFace = ({ hat, clothes, accessory }: Look): void => {
  const extra = own(EXTRAS, accessory)
  if (isBird() || isAllOver(clothes) || !(extra?.view === undefined || isAtNeck(accessory) || extra.view[2] === Infinity)) return
  const view = own(up.WARDROBE.hat, hat)?.view
  delete dressed.view
  delete dressed.mouth
  if (view !== undefined) Object.assign(dressed, { view, mouth: view[2] })
  dressed.isCovered = extra?.isSealed === true || (view !== undefined && extra?.isOnMouth === true)
}

/** Ears count as a hat, or as a part of one, so that upstream hides all of him. */
export const dress = (look: Look = {}, cap?: number): void => {
  up.dress(look, cap)
  setFit(fitOf(look))
  freeFace(look)
  const { tall, ears } = current()
  const [more, isOnHat] = own(HIGH, look.accessory) ?? [0, false]
  if (tall + more === 0) return
  const { hat } = dressed
  const earsOver = (from: number, to: number): number => (ears.some(([a, b]) => from < b && to > a) ? tall : 0)
  const over = (from: number, to: number): number => Math.max(hat?.over(from, to) ?? 0, earsOver(from, to))
  const highest = Math.max(tall, hat?.tall ?? 0)
  dressed.hat = { x: 0, y: 0, draw: () => undefined, isOnEars: false, ...hat, over, tall: Math.max(highest, isOnHat ? highest + more : more) }
}

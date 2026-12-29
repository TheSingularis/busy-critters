/** What the small ones wear. They have a chin as well, unless they are birds, so whatever is under one starts lower. */
import type { Look } from 'upstream-types'
import * as up from 'upstream/minis'
import type { Worn } from 'upstream/minis'
import { within } from 'upstream/pixels'
import { current } from './characters'
import { asCloth } from './fit'
import { isAllOver, isAtNeck } from './wardrobe'

export * from 'upstream/minis'

/** How far under the top of a small head upstream's collar is, and where the chin is if there is room for more. */
const COLLAR = 5
const CHIN = 7

export const worn = (look: Look = {}): Worn | undefined => {
  const all = up.worn(look)
  if (all === undefined) return undefined
  const { clothes, accessory, hat } = look
  const isUnder = isAtNeck(accessory)
  const [under, over] = [
    up.worn({ ...(clothes !== undefined && { clothes }), ...(isUnder && accessory !== undefined && { accessory }) }),
    up.worn({ ...(hat !== undefined && { hat }), ...(!isUnder && accessory !== undefined && { accessory }) }),
  ]

  return {
    // The arm on its far side is out of sight.
    arm: (x, y, isRight) => x !== 0 && asCloth(() => all.arm(x, y, isRight)),
    side: (x, from, shoulder, isRight) => x !== 0 && asCloth(() => all.side(x, from, shoulder, isRight)),
    face: (eye, y) => asCloth(() => all.face(eye, y)),
    body: (x, top, hem) =>
      asCloth(() => {
        if (current().isBird === true || isAllOver(clothes)) return all.body(x, top, hem)
        const high = hem - top
        const chin = high >= 10 ? CHIN : high - 2
        within(x + 1, top + chin, x + 11, hem, () => under?.body(x, top + chin - COLLAR, hem + chin - COLLAR))
        over?.body(x, top, hem)
      }),
  }
}

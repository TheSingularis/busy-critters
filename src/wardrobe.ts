/** Upstream's wardrobe, except that the owl's tufts count as a hat when he wears none, so upstream hides all of him. */
import type { Look } from 'upstream-types'
import { dressed } from 'upstream/pixels'
import * as up from 'upstream/wardrobe'

export * from 'upstream/wardrobe'

export const TALL = 5
const TUFTS = { x: 0, y: 0, draw: (): void => undefined, tall: TALL, over: (from: number, to: number): number => (from < 5 || to > 19 ? TALL : 0), isOnEars: false }
export const dress = (look?: Look, cap?: number): void => {
  up.dress(look, cap)
  dressed.hat ??= TUFTS
}

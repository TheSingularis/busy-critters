/** Upstream's wardrobe, except that ears count as a hat when there is none, so that upstream hides all of him. */
import type { Look } from 'upstream-types'
import { dressed } from 'upstream/pixels'
import * as up from 'upstream/wardrobe'
import { current } from './characters'

export * from 'upstream/wardrobe'

export const dress = (look?: Look, cap?: number): void => {
  up.dress(look, cap)
  const { tall, ears } = current()
  if (tall === 0) return
  dressed.hat ??= { x: 0, y: 0, draw: () => undefined, tall, over: (from, to) => (ears.some(([a, b]) => from < b && to > a) ? tall : 0), isOnEars: false }
}

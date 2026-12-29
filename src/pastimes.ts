/** Which of upstream's small things to do while nothing happens suit whom. */
import { IDLES } from 'upstream/idles'
import type { Live } from 'upstream/motion'
import { current } from './characters'

/** Whoever rests sitting down can't balance on one side, and has no need to sit down for a bit. */
const ON_FEET = new Set(['Balances on one side', 'Sits down for a bit'])
export const suits = (name: string): boolean => current().isBird === true || !ON_FEET.has(name)

/** Has him do something else if what he just started doesn't suit him. Upstream picks anew at once, and not the same. */
export const pickAnother = (live: Live): void => {
  if (live.idle === undefined || live.idle.t > 0 || suits(IDLES[live.idle.which]?.name ?? '')) return
  delete live.idle
  live.untilIdle = 0
}

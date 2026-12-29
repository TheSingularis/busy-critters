/**
 * What he has on that `skin.ts` draws along with the body that it goes on. `wardrobe.ts` sets it before each picture. Upstream
 * puts everything on after his body, but here his chest is drawn anew under an arm that moves.
 */
export type Core = readonly [x: number, y: number]
export type Fit = {
  /** Behind him: a cape or wings. */
  back?: (core: Core, isUp: boolean) => void
  /** On his chest: clothes, and what is around his neck. */
  chest?: (core: Core, isUp: boolean) => void
  /** What hangs from his face down over that. */
  chin?: () => void
  /** Whether he is inside of something that is wider than he is. */
  isWide?: boolean
  /** How far under his eyes his own nose and mouth begin to show, under what he has over them. */
  noseFrom?: number
  /** The colours of a sleeve and its cuff. */
  sleeve?: readonly [color: string, cuff: string]
}
export let fit: Fit = {}
export const setFit = (to: Fit): void => void (fit = to)

let isCloth = false
/** Whether what is being drawn is to wear, so that nothing in it is taken for a part of him. */
export const isDrawingCloth = (): boolean => isCloth
export const asCloth = (draw: () => void): void => {
  const was = isCloth
  isCloth = true
  draw()
  isCloth = was
}

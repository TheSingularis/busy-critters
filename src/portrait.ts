/** A small picture of him, sitting, for the menus. */
import type { Look } from 'upstream-types'
import { frame, WIDTH } from 'upstream/scenes'
import { paintParts } from './pet'

/** The part of his picture that he and any hat are in. */
const [LEFT, ACROSS] = [9, 44]
const BOTTOM = 48

/** Draws whoever is current. `down` is how much there is above his feet, in his own pixels, and `scale` how many of the picture's go into one. */
export const portrait = (canvas: HTMLCanvasElement, look: Look, down: number, scale = 2): void => {
  const whole = document.createElement('canvas')
  paintParts(whole, frame('idle', 5, 0, undefined, { helpers: [], room: 0 }, 0, undefined, false, { outfit: look }), WIDTH, scale)
  Object.assign(canvas, { width: ACROSS * scale, height: down * scale })
  canvas.getContext('2d')?.drawImage(whole, LEFT * scale, (BOTTOM - down) * scale, ACROSS * scale, down * scale, 0, 0, ACROSS * scale, down * scale)
}

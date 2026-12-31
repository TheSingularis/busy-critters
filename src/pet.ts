/** Draws him on a canvas and keeps his time: upstream's `clawd.tsx`, for a web page instead of the desktop app. */
import type { Doing } from 'upstream-types'
import { nextArrival } from 'upstream/arrivals'
import { greet, isGreeting, press, step, typing } from 'upstream/clicks'
import { begin, betweenOf, dropOf, FRAME_MS, FRAMES_PER_TICK, hear, idleOf, isMoving, move, putsOffArriving, stillOf, tick, timekeeper, timeOf } from 'upstream/motion'
import type { Live } from 'upstream/motion'
import { deliver } from 'upstream/post'
import { frame, HEIGHT, HELPER_WIDTH, JUMP, PER_COLUMN, PER_ROW, WIDTH } from 'upstream/scenes'
import type { Part } from 'upstream/scenes'
import { crewIn } from './outfits'
import { pickAnother } from './pastimes'
import { inkOf } from './skin'

const partsOf = (live: Live, room: number, isStill: boolean): Part[] => {
  const shown = isStill && live.shown !== undefined ? { act: live.shown.act, t: 18 } : live.shown
  const helpers = isStill ? live.helpers.map(helper => ({ ...helper, age: 60, isBlinking: false, ...(helper.leaving !== undefined && { leaving: helper.cut === undefined ? JUMP : 3 }) })) : typing(live)
  greet(live, isStill)

  return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, shown, { helpers, room }, dropOf(live), isStill ? undefined : idleOf(live), !isStill && live.lids.shut > 0, isStill ? stillOf(live) : betweenOf(live))
}

export const paintParts = (canvas: HTMLCanvasElement, parts: readonly Part[], width: number, scale: number): void => {
  const [w, h] = [width * scale, HEIGHT * scale]
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const ink = canvas.getContext('2d')
  if (ink === null) return
  ink.clearRect(0, 0, w, h)
  for (const [x, y, across, down, color] of parts) {
    ink.fillStyle = inkOf(color)
    ink.fillRect(x * scale, y * scale, across * scale, down * scale)
  }
}

export class Pet {
  readonly canvas = document.createElement('canvas')
  private live: Live
  private parts: Part[] = []
  private room = 0
  /** Screen pixels to one of his. */
  private scale = 2
  private timer: ReturnType<typeof setInterval> | undefined
  private still = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(doing: Doing, outfit: unknown, lastArrival: unknown, arrived: (which: number) => void) {
    const which = nextArrival(lastArrival)
    arrived(which)
    this.live = begin(doing, crewIn(outfit), which)
  }
  hear(doing: Doing): void {
    hear(this.live, doing)
  }
  /** He goes down to change, and so do his helpers. */
  wear(outfit: unknown): void {
    this.live.wants = crewIn(outfit)
  }
  /** Fits him into so many CSS pixels, at about `size` CSS pixels to one of his. */
  fit(across: number, size: number): void {
    const scale = Math.max(1, Math.round(size * devicePixelRatio))
    const each = scale / devicePixelRatio
    const room = Math.max(0, Math.min(5, Math.floor((across / each - WIDTH) / HELPER_WIDTH)))
    if (scale === this.scale && room === this.room && this.canvas.style.width !== '') return
    Object.assign(this, { scale, room })
    this.canvas.style.width = `${(WIDTH + room * HELPER_WIDTH) * each}px`
    this.canvas.style.height = `${HEIGHT * each}px`
    this.draw()
  }
  start(): void {
    if (this.timer !== undefined) return
    const { live } = this
    let frames = 0
    let drawn = ''
    const isOnTime = timekeeper(performance.now())
    this.timer = setInterval(() => {
      const isLate = !isOnTime(performance.now())
      if (isLate && putsOffArriving(live)) return
      const isStill = this.still.matches
      frames = (frames + 1) % FRAMES_PER_TICK
      if (frames === 0) {
        tick(live, document.hasFocus() && !isStill)
        pickAnother(live)
      }
      deliver(live, this.room, isStill)
      move(live, this.room, isStill)
      step(live, isStill)
      if (isLate || document.hidden || (frames !== 0 && !isMoving(live) && !isGreeting(live))) return
      const parts = partsOf(live, this.room, isStill)
      const key = JSON.stringify(parts)
      if (key === drawn) return
      drawn = key
      this.draw(parts)
    }, FRAME_MS)
  }
  stop(): void {
    clearInterval(this.timer)
    this.timer = undefined
  }
  /** Shows someone else at once, also while he stands still. */
  redraw(): void {
    this.draw()
  }
  private draw(parts = partsOf(this.live, this.room, this.still.matches)): void {
    this.parts = parts
    paintParts(this.canvas, parts, WIDTH + this.room * HELPER_WIDTH, this.scale)
  }
  /** Where a point of the page is on his picture. */
  private at(x: number, y: number): [number, number] {
    const { left, top, width, height } = this.canvas.getBoundingClientRect()

    return [((x - left) / width) * (WIDTH + this.room * HELPER_WIDTH), ((y - top) / height) * HEIGHT]
  }
  isOver(clientX: number, clientY: number): boolean {
    const [x, y] = this.at(clientX, clientY)

    return this.parts.some(([left, top, w, h]) => x >= left && x < left + w && y >= top && y < top + h)
  }
  click(clientX: number, clientY: number): void {
    const [x, y] = this.at(clientX, clientY)
    const at = { x: x / PER_COLUMN, y: y / PER_ROW }
    press(this.live, this.room, { type: 'down', button: 'left', x: Math.floor(at.x), y: Math.floor(at.y), fine: at } as Parameters<typeof press>[2], () => partsOf(this.live, this.room, this.still.matches))
  }
}

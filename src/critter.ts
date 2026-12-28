/** One of them, on one message box. */
import type { Doing } from 'upstream-types'
import { HOST } from './life'
import { Pet } from './pet'
import { isShown } from './page'

const SIZES: Readonly<Record<string, number>> = { small: 1, medium: 1.5, large: 2 }
/** Pixels in from the right end of the message box. */
const INSET = 12
/** How long after a finger is lifted its click may still come, in milliseconds. */
const CLICK_COMES = 400
export type Settings = { on: boolean; size: string; character: unknown; arrival?: unknown }

export class Critter {
  readonly host = document.createElement(HOST)
  box: Element | undefined
  private pet: Pet | undefined
  private doing: Doing | undefined
  private letGo: ReturnType<typeof setTimeout> | undefined

  constructor(private settings: Settings) {
    this.host.style.cssText = 'all:initial;position:fixed;z-index:20;display:none;pointer-events:none'
    this.host.setAttribute('aria-hidden', 'true')
    this.host.dataset.act = 'idle'
  }
  hear(doing: Doing): void {
    this.doing = doing
    this.host.dataset.act = doing.act
    this.host.dataset.helpers = String(doing.helpers.length)
    this.pet?.hear(doing)
  }
  redraw(): void {
    this.pet?.redraw()
  }
  hide(): void {
    this.host.style.display = 'none'
    this.pet?.stop()
  }
  /** Only what is really drawn of him can be clicked. The page under the rest of his picture stays in reach. */
  point(x: number, y: number): boolean {
    const isOver = this.host.style.display === 'block' && this.pet?.isOver(x, y) === true
    this.host.style.pointerEvents = isOver ? 'auto' : 'none'

    return isOver
  }
  /**
   * A finger gives no sign before it comes down, so by then it is on whatever is under him. If it is on what is drawn of him,
   * this keeps it from the page, and has him in the way for the click that follows.
   */
  touch(event: PointerEvent): void {
    if (!this.point(event.clientX, event.clientY)) return
    clearTimeout(this.letGo)
    // Without this the message box would lose the cursor, and with it the keyboard.
    event.preventDefault()
    event.stopImmediatePropagation()
    this.pet?.click(event.clientX, event.clientY)
  }
  /** Out of the way again. A finger that comes down beside him would otherwise be on him, as nothing says that it is coming. */
  lift(): void {
    clearTimeout(this.letGo)
    this.letGo = setTimeout(() => (this.host.style.pointerEvents = 'none'), CLICK_COMES)
  }
  /** Follows the message box as it grows, moves, goes and comes back. */
  place(): void {
    const { settings, host, box, doing } = this
    if (!settings.on || doing === undefined || box === undefined || !box.isConnected || !isShown(box)) return this.hide()
    if (this.pet === undefined) {
      this.pet = new Pet(doing, settings.arrival, arrival => {
        settings.arrival = arrival
        void chrome.storage.local.set({ arrival })
      })
      const { canvas } = this.pet
      canvas.style.cssText = 'display:block'
      canvas.addEventListener('pointerdown', event => {
        if (event.button !== 0) return
        // Or the message box would lose the cursor.
        event.preventDefault()
        this.pet?.click(event.clientX, event.clientY)
      })
      host.attachShadow({ mode: 'closed' }).append(canvas)
    }
    if (!host.isConnected) document.documentElement.append(host)
    const { left, right, top } = box.getBoundingClientRect()
    this.pet.fit(right - left - INSET * 2, SIZES[settings.size] ?? 1.5)
    Object.assign(host.style, { display: 'block', right: `${document.documentElement.clientWidth - right + INSET}px`, bottom: `${innerHeight - top}px` })
    this.pet.start()
  }
}

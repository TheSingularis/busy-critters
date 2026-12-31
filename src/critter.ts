/** One of them, on one message box. */
import type { Doing } from 'upstream-types'
import { HOST } from './life'
import { isMenuOpen, openMenu } from './menu'
import { lookFrom } from './outfits'
import { Pet } from './pet'
import { isShown } from './page'

const SIZES: Readonly<Record<string, number>> = { small: 1, medium: 1.5, large: 2 }
/** Pixels in from the right end of the message box. */
const INSET = 12
/** How long after a finger is lifted its click may still come, in milliseconds. */
const CLICK_COMES = 400
/** How long a finger stays on him to open the menu, and how far it may slip meanwhile. Not every phone tells the page of that by itself. */
const STAYS = 500
const SLIPS = 10
/** How much of his picture the menu over him leaves in sight. */
const CLEAR = 0.15
export type Settings = { on: boolean; size: string; character: unknown; outfit?: unknown; arrival?: unknown }

export class Critter {
  readonly host = document.createElement(HOST)
  box: Element | undefined
  private pet: Pet | undefined
  private doing: Doing | undefined
  private letGo: ReturnType<typeof setTimeout> | undefined
  private held: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | undefined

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
  wear(outfit: unknown): void {
    this.pet?.wear(outfit)
  }
  hide(): void {
    this.unhold()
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
    this.unhold()
    const { clientX: x, clientY: y } = event
    this.held = { x, y, timer: setTimeout(() => this.offer(x), STAYS) }
  }
  slide({ clientX, clientY }: PointerEvent): void {
    if (this.held !== undefined && Math.hypot(clientX - this.held.x, clientY - this.held.y) > SLIPS) this.unhold()
  }
  private unhold(): void {
    clearTimeout(this.held?.timer)
    this.held = undefined
  }
  /** The menu over him. Whoever is in this tab, or in another one, hears of what is picked from the storage, as when it is picked in the settings. */
  private offer(x: number): void {
    const { box, host, settings } = this
    if (box === undefined || host.style.display !== 'block') return
    const { top, height } = host.getBoundingClientRect()
    openMenu({ x, foot: top + height * CLEAR, box, now: lookFrom(settings.outfit), wear: outfit => void chrome.storage.local.set({ outfit }) })
  }
  /** Out of the way again. A finger that comes down beside him would otherwise be on him, as nothing says that it is coming. */
  lift(): void {
    this.unhold()
    clearTimeout(this.letGo)
    this.letGo = setTimeout(() => (this.host.style.pointerEvents = 'none'), CLICK_COMES)
  }
  /** Follows the message box as it grows, moves, goes and comes back. */
  place(): void {
    const { settings, host, box, doing } = this
    if (!settings.on || doing === undefined || box === undefined || !box.isConnected || !isShown(box)) return this.hide()
    if (this.pet === undefined) {
      this.pet = new Pet(doing, settings.outfit, settings.arrival, arrival => {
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
      // A right click would take the cursor out of the message box too.
      canvas.addEventListener('mousedown', event => event.preventDefault())
      canvas.addEventListener('contextmenu', event => {
        event.preventDefault()
        event.stopPropagation()
        if (!isMenuOpen()) this.offer(event.clientX)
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

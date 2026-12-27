/** Puts him on the message box, and passes on what `tap.ts` and the page itself say. */
import { Brain } from './brain'
import type { News } from './news'
import { become, DEFAULT } from './characters'
import { Pet } from './pet'

const FROM = 'busy-critters'
const SIZES: Readonly<Record<string, number>> = { small: 1, medium: 1.5, large: 2 }
/** Pixels in from the right end of the message box. */
const INSET = 12
/** All that this relies on in claude.ai's page. When the site changes, look here first. */
const PAGE = {
  input: ['[data-testid="chat-input"]', 'div.ProseMirror[contenteditable="true"]'],
  stop: ['[data-testid="chat-input-stop"]', 'button[aria-label="Stop response"]'],
  /** What a stop button in the message box may be called, where it is none of those. The microphone has one too. */
  stops: /^(stop|interrupt)\b(?!.*(record|dictat|listen|voice|mic))/i,
  writing: '[data-is-streaming="true"]',
}

const isShown = (one: Element): boolean => {
  const { width, height } = one.getBoundingClientRect()

  return width > 0 && height > 0
}
const find = (selectors: readonly string[]): Element | undefined => {
  for (const selector of selectors) {
    const one = [...document.querySelectorAll(selector)].find(isShown)
    if (one !== undefined) return one
  }
  return undefined
}
/** The box one sees around the input: the outermost thing near it with round corners and a background, border or shadow. */
const boxOf = (input: Element): Element => {
  let box = input
  for (let one: Element | null = input, i = 0; one !== null && one !== document.body && i < 10; one = one.parentElement, i++) {
    const style = getComputedStyle(one)
    const isDrawn = !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor) || style.boxShadow !== 'none' || parseFloat(style.borderTopWidth) > 0
    if (parseFloat(style.borderTopLeftRadius) >= 6 && isDrawn && one.getBoundingClientRect().height < innerHeight * 0.7) box = one
  }
  return box
}

/** Whether a picture is nothing but a filled square, as on a stop button in any language. */
const isSquare = (svg: SVGSVGElement): boolean => {
  const shapes = [...svg.querySelectorAll<SVGGeometryElement>('path, rect, circle, line, polyline, polygon, ellipse')]
  const [shape] = shapes
  if (shapes.length !== 1 || shape === undefined) return false
  const { x, y, width, height } = shape.getBBox()
  if (width === 0 || Math.abs(width - height) > width * 0.1) return false

  return [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].every(([across = 0, down = 0]) => shape.isPointInFill(new DOMPoint(x + width * across, y + height * down)))
}
/** How the stop button was found, if there is one. */
const stopIn = (box: Element | undefined): 'name' | 'label' | 'shape' | undefined => {
  if (find(PAGE.stop) !== undefined) return 'name'
  const buttons = [...(box?.querySelectorAll('button') ?? [])].filter(isShown)
  if (buttons.some(one => PAGE.stops.test(one.getAttribute('aria-label') ?? one.title) || /(^|-)(stop|interrupt)(-|$)/.test(one.dataset.testid ?? ''))) return 'label'
  // A label that says something else, such as that the microphone is on, counts for more than the picture.
  return buttons.some(one => !/record|dictat|listen|voice|mic/i.test(one.getAttribute('aria-label') ?? '') && [...one.querySelectorAll('svg')].some(isSquare)) ? 'shape' : undefined
}

/** A reply adds this many letters to the page between two looks, twice in a row, and may rest for so long, in milliseconds. */
const LETTERS = 6
const RESTS = 2500
let long = 0
let growing = 0
let grewAt = Number.NEGATIVE_INFINITY
/** Whether an answer is being written. Where the page doesn't say, by how much text there is: its length is all that is looked at. */
const isWriting = (box: Element | undefined, now: number): boolean => {
  if (document.querySelector(PAGE.writing) !== null) return true
  // All of it, since not every page of the site keeps its chat in the `main` part.
  const page = document.body
  const length = (page.textContent?.length ?? 0) - (box !== undefined && page.contains(box) ? (box.textContent?.length ?? 0) : 0)
  growing = length - long >= LETTERS ? growing + 1 : 0
  long = length
  if (growing >= 2) grewAt = now

  return now - grewAt < RESTS
}

const settings: { on: boolean; size: string; character: unknown; arrival?: unknown } = { on: true, size: 'medium', character: DEFAULT }
const host = document.createElement('busy-critters')
host.style.cssText = 'all:initial;position:fixed;z-index:20;display:none;pointer-events:none'
host.setAttribute('aria-hidden', 'true')
host.dataset.act = 'idle'
let pet: Pet | undefined
let box: Element | undefined

const brain = new Brain(doing => {
  host.dataset.act = doing.act
  pet?.hear(doing)
})

const hide = (): void => {
  host.style.display = 'none'
  pet?.stop()
}
/** Follows the message box as it grows, moves, goes and comes back. */
const place = (): void => {
  if (!settings.on || box === undefined || !box.isConnected || !isShown(box)) return hide()
  if (pet === undefined) {
    pet = new Pet(brain.now(), settings.arrival, arrival => void chrome.storage.local.set({ arrival }))
    pet.canvas.style.cssText = 'display:block'
    const { canvas } = pet
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return
      // Or the message box would lose the cursor.
      event.preventDefault()
      pet?.click(event.clientX, event.clientY)
    })
    host.attachShadow({ mode: 'closed' }).append(canvas)
  }
  if (!host.isConnected) document.documentElement.append(host)
  const { left, right, top } = box.getBoundingClientRect()
  pet.fit(right - left - INSET * 2, SIZES[settings.size] ?? 1.5)
  Object.assign(host.style, { display: 'block', right: `${document.documentElement.clientWidth - right + INSET}px`, bottom: `${innerHeight - top}px` })
  pet.start()
}

window.addEventListener('message', ({ source, origin, data }) => {
  if (source === window && origin === location.origin && data?.from === FROM && typeof data.news?.k === 'string') brain.hear(data.news as News)
})
// Only what is really drawn of him can be clicked. The page under the rest of his picture stays in reach.
window.addEventListener('pointermove', event => {
  if (pet !== undefined && host.style.display === 'block') host.style.pointerEvents = pet.isOver(event.clientX, event.clientY) ? 'auto' : 'none'
}, { passive: true })
chrome.storage.onChanged.addListener(changes => {
  if (changes.on !== undefined) settings.on = changes.on.newValue !== false
  if (changes.size !== undefined) settings.size = String(changes.size.newValue)
  if (changes.character !== undefined) {
    become(changes.character.newValue)
    pet?.redraw()
  }
})

void chrome.storage.local.get(['on', 'size', 'character', 'arrival']).then(kept => {
  Object.assign(settings, kept)
  become(settings.character)
  setInterval(() => {
    const input = find(PAGE.input)
    box = input && boxOf(input)
    const now = performance.now()
    const stop = stopIn(box)
    host.dataset.stop = stop ?? ''
    // Without a stop button nobody asks, and a long chat need not be measured.
    const letGo = brain.look(stop !== undefined, stop !== undefined && isWriting(box, now), now)
    if (letGo.length > 0) window.postMessage({ from: `${FROM}-back`, letGo }, location.origin)
  }, 400)
  setInterval(place, 50)
})

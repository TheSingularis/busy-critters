/** Puts him on the message box, and passes on what `tap.ts` and the page itself say. */
import { Brain } from './brain'
import type { News } from './brain'
import { become, DEFAULT } from './characters'
import { answer, clear, HOST } from './life'
import { Pet } from './pet'

const FROM = 'busy-critters'
const SIZES: Readonly<Record<string, number>> = { small: 1, medium: 1.5, large: 2 }
/** Pixels in from the right end of the message box. */
const INSET = 12
/** All that this relies on in claude.ai's page. When the site changes, look here first. */
const PAGE = {
  input: ['[data-testid="chat-input"]', 'div.ProseMirror[contenteditable="true"]'],
  stop: ['[data-testid="chat-input-stop"]', 'button[aria-label="Stop response"]'],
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

const settings: { on: boolean; size: string; character: unknown; arrival?: unknown } = { on: true, size: 'medium', character: DEFAULT }
const host = document.createElement(HOST)
host.style.cssText = 'all:initial;position:fixed;z-index:20;display:none;pointer-events:none'
host.setAttribute('aria-hidden', 'true')
host.dataset.act = 'idle'
let pet: Pet | undefined
let box: Element | undefined
const life = new AbortController()
const { signal } = life

const brain = new Brain(doing => {
  host.dataset.act = doing.act
  pet?.hear(doing)
})

const hide = (): void => {
  host.style.display = 'none'
  pet?.stop()
}
/** Whether the extension has been removed, switched off or replaced. Chromium lets this file go on then; Firefox stops it. */
const isGone = (): boolean => {
  if (!signal.aborted && chrome.runtime?.id === undefined) {
    life.abort()
    hide()
    host.remove()
  }
  return signal.aborted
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
}, { signal })
// Only what is really drawn of him can be clicked. The page under the rest of his picture stays in reach.
window.addEventListener('pointermove', event => {
  if (pet !== undefined && host.style.display === 'block') host.style.pointerEvents = pet.isOver(event.clientX, event.clientY) ? 'auto' : 'none'
}, { passive: true, signal })
chrome.storage.onChanged.addListener(changes => {
  if (changes.on !== undefined) settings.on = changes.on.newValue !== false
  if (changes.size !== undefined) settings.size = String(changes.size.newValue)
  if (changes.character !== undefined) {
    become(changes.character.newValue)
    pet?.redraw()
  }
})

clear()
answer(signal)
void chrome.storage.local.get(['on', 'size', 'character', 'arrival']).then(kept => {
  Object.assign(settings, kept)
  become(settings.character)
  const looking = setInterval(() => {
    if (isGone()) return clearInterval(looking)
    const input = find(PAGE.input)
    box = input && boxOf(input)
    const letGo = brain.look(find(PAGE.stop) !== undefined, document.querySelector(PAGE.writing) !== null, performance.now())
    if (letGo.length > 0) window.postMessage({ from: `${FROM}-back`, letGo }, location.origin)
  }, 400)
  const placing = setInterval(() => (isGone() ? clearInterval(placing) : place()), 50)
})

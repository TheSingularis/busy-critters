/** Puts one of them on each message box, and passes on what `tap.ts` and the page itself say. */
import { Brain } from './brain'
import { become, DEFAULT } from './characters'
import { Critter } from './critter'
import type { Settings } from './critter'
import { answer, BACK, clear, HERE, NEWS, sendAway } from './life'
import { closeMenu, isOnMenu } from './menu'
import type { News } from './news'
import { isHere, siteAt } from './sites'
import type { Kept } from './sites'
import { draftIn, places, statusIn, stopIn, threadsAtWork, writingWatch } from './page'

const SITE = siteAt(location.hostname)
const settings: Settings = { on: true, size: 'medium', character: DEFAULT }
/** Which other sites he is wanted on. */
const kept: Kept = {}
/**
 * The first is on the only message box there is, and follows everything. With a thread open beside a project's chat it
 * keeps to the chat, and the second has the thread.
 */
const [first, second] = [new Critter(settings), new Critter(settings)]
let isSplit = false
let isStarted = false
const life = new AbortController()
const { signal } = life
const leave = (): void => {
  life.abort()
  closeMenu()
  for (const one of [first, second]) {
    one.hide()
    one.host.remove()
  }
}
/** Whether the extension has been removed, switched off or replaced. Chromium lets this file go on then; Firefox stops it. */
const isGone = (): boolean => {
  if (!signal.aborted && chrome.runtime?.id === undefined) leave()

  return signal.aborted
}
/** This site was switched off in the settings, or this is something else on the same computer as someone's Open WebUI. */
const goIfUnwanted = (): boolean => {
  if (signal.aborted || isHere(SITE, location.origin, kept)) return signal.aborted
  leave()
  sendAway()

  return true
}
const everything = new Brain(doing => { if (!isSplit) first.hear(doing) })
const chat = new Brain(doing => { if (isSplit) first.hear(doing) })
const beside = new Brain(doing => second.hear(doing))
first.hear(everything.now())
second.hear(beside.now())

window.addEventListener('message', ({ source, origin, data }) => {
  if (source !== window || origin !== location.origin || data?.from !== NEWS || typeof data.news?.k !== 'string') return
  const news = data.news as News
  everything.hear(news)
  ;(news.isBeside === true ? beside : chat).hear(news)
}, { signal })
const isFinger = ({ pointerType }: PointerEvent): boolean => pointerType === 'touch'
window.addEventListener('pointermove', event => [first, second].forEach(one => (isFinger(event) ? one.slide(event) : one.point(event.clientX, event.clientY))), { passive: true, signal })
window.addEventListener('pointerdown', event => {
  if (!isFinger(event) || isOnMenu(event)) return
  closeMenu()
  ;[first, second].forEach(one => one.touch(event))
}, { capture: true, signal })
for (const over of ['pointerup', 'pointercancel'] as const) window.addEventListener(over, event => { if (isFinger(event)) [first, second].forEach(one => one.lift()) }, { capture: true, signal })
chrome.storage.onChanged.addListener(changes => {
  if (changes.on !== undefined) settings.on = changes.on.newValue !== false
  if (changes.size !== undefined) settings.size = String(changes.size.newValue)
  if (changes.outfit !== undefined) {
    settings.outfit = changes.outfit.newValue
    ;[first, second].forEach(one => one.wear(settings.outfit))
  }
  if (changes.character !== undefined) {
    become(changes.character.newValue)
    ;[first, second].forEach(one => one.redraw())
  }
  if (changes.sites !== undefined) kept.sites = changes.sites.newValue as Kept['sites']
  if (changes.webui !== undefined) kept.webui = changes.webui.newValue as Kept['webui']
  if (isStarted) goIfUnwanted()
})

// The settings ask whether anyone is in this tab.
chrome.runtime?.onMessage.addListener((message, _, answerTo) => { if (message === HERE && !signal.aborted) answerTo(true) })

const watches = [writingWatch(), writingWatch()]
const look = (): void => {
  const found = places()
  if (isSplit !== found.length > 1) {
    isSplit = found.length > 1
    first.hear((isSplit ? chat : everything).now())
  }
  const now = performance.now()
  const letGo = [first, second].flatMap((one, i) => {
    const place = found[i]
    one.box = place?.box
    const stop = place && stopIn(place)
    one.host.dataset.stop = stop ?? ''
    const brain = i === 1 ? beside : isSplit ? chat : everything
    if (place === undefined) return i === 0 ? brain.look(false, false, now) : []
    // While nothing goes on nobody asks, and a long chat need not be measured.
    const isAtWork = stop !== undefined || brain.isAtWork()
    const { act, agents, over } = isAtWork ? statusIn(place) : { act: undefined, agents: 0, over: [] }
    brain.see(agents, act, over)
    if (i === 0) brain.seeThreads(isSplit ? 0 : threadsAtWork(), now)
    return brain.look(stop !== undefined, isAtWork && watches[i]!(place, now), now, draftIn(place))
  })
  if (letGo.length > 0) window.postMessage({ from: BACK, letGo }, location.origin)
}

clear()
answer(signal)
void chrome.storage.local.get(['on', 'size', 'character', 'outfit', 'arrival', 'sites', 'webui']).then(({ sites, webui, ...rest }) => {
  Object.assign(settings, rest)
  Object.assign(kept, { sites, webui })
  isStarted = true
  if (goIfUnwanted()) return
  become(settings.character)
  const looking = setInterval(() => (isGone() ? clearInterval(looking) : look()), 400)
  const placing = setInterval(() => (isGone() ? clearInterval(placing) : [first, second].forEach(one => one.place())), 50)
})

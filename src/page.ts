/** Finds what is needed of the page: its message boxes, its stop button, and whether an answer is being written. `sites.ts` has the names. */
import type { Act } from 'upstream-types'
import { actIn, overIn } from './acts'
import { siteAt } from './sites'

const { page: PAGE, id: SITE } = siteAt(location.hostname)
/** What a stop button in the message box may be called, where it has no name that is known. The microphone has one too. */
const STOPS = /^(stop|interrupt)\b(?!.*(record|dictat|listen|voice|mic))/i
/** claude.ai's line that says what Claude is at, and the part of it that is read out. */
const LINE = '[data-testid="TurnStatus"]'
const SAYS = '[role="status"], [data-testid="status"]'

export const isShown = (one: Element): boolean => {
  const { width, height } = one.getBoundingClientRect()

  return width > 0 && height > 0
}
const find = (selectors: readonly string[], within: ParentNode = document): Element | undefined => {
  for (const selector of selectors) {
    const one = [...within.querySelectorAll(selector)].find(isShown)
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
/** A message box, and the part of the page that goes with it. */
export type Place = { box: Element; panel: Element }
/** The message box of the chat, and the one of the thread that is open beside it. */
export const places = (): Place[] => {
  const input = find(PAGE.input)
  if (input === undefined) return []
  const box = boxOf(input)
  const alone = [{ box, panel: document.body }]
  if (!/\bcmsg_/.test(location.href)) return alone
  const boxes = [...new Set([...document.querySelectorAll(PAGE.input.join())].filter(isShown).map(boxOf))]
  const [first, ...others] = boxes.filter(one => !boxes.some(other => other !== one && other.contains(one))).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
  const last = others.at(-1)
  // One above the other are not two conversations.
  if (first === undefined || last === undefined || first.getBoundingClientRect().right > last.getBoundingClientRect().left) return alone
  const panelOf = (one: Element, other: Element): Element => {
    let panel = one
    while (panel.parentElement !== null && !panel.parentElement.contains(other)) panel = panel.parentElement
    return panel
  }

  return [{ box: first, panel: panelOf(first, last) }, { box: last, panel: panelOf(last, first) }]
}
/** How the stop button was found, if there is one. */
export const stopIn = ({ box, panel }: Place): 'name' | 'label' | 'shape' | undefined => {
  if (find(PAGE.stop, panel) !== undefined) return 'name'
  const buttons = [...box.querySelectorAll('button')].filter(isShown)
  if (buttons.some(one => STOPS.test(one.getAttribute('aria-label') ?? one.title) || /(^|-)(stop|interrupt)(-|$)/.test(one.dataset.testid ?? ''))) return 'label'
  // A label that says something else, such as that the microphone is on, counts for more than the picture.
  return buttons.some(one => !/record|dictat|listen|voice|mic/i.test(one.getAttribute('aria-label') ?? '') && [...one.querySelectorAll('svg')].some(isSquare)) ? 'shape' : undefined
}

/** What the line above an answer in progress says, for when nothing else tells. In English only. */
export type Status = { act: Act | undefined; agents: number; over: Act[] }
const AGENT = /^Running an agent$/
const AGENTS = /^(?:Running )?(\d+) agents$/
const MOST_AGENTS = 20
/** On other sites: what is read out, and the words that are known to stand there while something goes on. */
const statusElsewhere = ({ panel }: Place): Status => {
  const { status, words = {} } = PAGE
  for (const [text, act] of Object.entries(words)) {
    const found = document.evaluate(`.//span[text()="${text}"]`, panel, null, XPathResult.FIRST_ORDERED_NODE_TYPE).singleNodeValue
    if (found instanceof Element && isShown(found)) return { act, agents: 0, over: [] }
  }
  const acts = status === undefined ? [] : [...panel.querySelectorAll(status)].map(one => actIn(one.textContent?.trim() ?? ''))

  return { act: acts.findLast(one => one !== undefined), agents: 0, over: [] }
}
export const statusIn = (place: Place): Status => {
  const { panel } = place
  if (SITE !== 'claude') return statusElsewhere(place)
  const line = [...panel.querySelectorAll(LINE)].at(-1)
  const said = line?.querySelector(SAYS)?.textContent?.trim() ?? ''
  const act = actIn(said)
  if (line === undefined) return { act, agents: 0, over: [] }
  // The agents are listed under the line, if the list is open. Only the innermost elements count, and not what is only read out.
  const words = [...(line.parentElement ?? line).querySelectorAll('*')].filter(one => one.childElementCount === 0 && one.closest(SAYS) === null).map(one => one.textContent?.trim() ?? '')
  const count = Math.max(0, ...[said, ...words].map(one => Number(AGENTS.exec(one)?.[1] ?? 0)))
  // The line itself says so as well.
  const listed = words.filter(one => AGENT.test(one)).length - 1

  return { act, over: overIn(said), agents: Math.min(MOST_AGENTS, count > 0 ? count : listed > 0 ? listed : act === 'team' ? 1 : 0) }
}
const TYPED = '[contenteditable="true"], textarea'
/** `Working · 2`, as the overview beside a project's chat heads its list of threads. In English only. */
const WORKING = /^Working\s*·?\s*(\d+)$/
/** How many threads a project's page itself lists as at work, for when nothing else tells. An open thread has a critter of its own. */
export const threadsAtWork = (): number => {
  if (SITE !== 'claude' || !/\/project\//.test(location.pathname) || /\bcmsg_/.test(location.href)) return 0
  const found = document.evaluate('//body//text()[starts-with(normalize-space(), "Working")]', document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE)
  for (let i = 0; i < found.snapshotLength; i++) {
    // The number may be in an element of its own, next to the word or a little further out. What someone wrote is no heading.
    let one = found.snapshotItem(i)?.parentElement
    if (one == null || one.closest(`article, ${TYPED}`) !== null) continue
    for (let up = 0; up < 3 && one != null; up++, one = one.parentElement) {
      const count = WORKING.exec(one.textContent?.trim() ?? '')?.[1]
      if (count !== undefined && isShown(one)) return Math.min(MOST_AGENTS, Number(count))
    }
  }
  return 0
}
/** How much is typed in a message box. */
export const draftIn = ({ box }: Place): number => [...box.querySelectorAll(TYPED), box].reduce((sum, one) => sum + (one instanceof HTMLTextAreaElement ? one.value.length : one.matches(TYPED) ? (one.textContent?.trim().length ?? 0) : 0), 0)
/** A reply adds this many letters to the page between two looks, twice in a row, and may rest for so long, in milliseconds. */
const LETTERS = 6
const RESTS = 2500
/** Says whether an answer is being written. Where the page doesn't say, by how much text there is: its length is all that is looked at. */
export const writingWatch = (): ((place: Place, now: number) => boolean) => {
  let long = 0
  let growing = 0
  let grewAt = Number.NEGATIVE_INFINITY

  return ({ box, panel }, now) => {
    if (PAGE.writing !== undefined && panel.querySelector(PAGE.writing) !== null) return true
    // What someone types is not Claude's, in whichever message box.
    const typed = [...panel.querySelectorAll(TYPED)].filter(one => !box.contains(one)).reduce((sum, one) => sum + (one.textContent?.length ?? 0), 0)
    const length = (panel.textContent?.length ?? 0) - (box.textContent?.length ?? 0) - typed
    growing = length - long >= LETTERS ? growing + 1 : 0
    long = length
    if (growing >= 2) grewAt = now

    return now - grewAt < RESTS
  }
}

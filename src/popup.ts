/** The settings: who he is, how big, and whether he is there. */
import type { Look } from 'upstream-types'
import { become, CHARACTERS, DEFAULT } from './characters'
import { HERE } from './life'
import { lookFrom, OUTFITS, PIECES, surprise } from './outfits'
import type { Slot } from './outfits'
import { portrait } from './portrait'

const on = document.querySelector<HTMLInputElement>('#on')!
const size = document.querySelector<HTMLSelectElement>('#size')!
const list = document.querySelector<HTMLElement>('#characters')!
document.querySelector<HTMLElement>('#version')!.textContent = `v${chrome.runtime!.getManifest().version}`
const keep = (items: Record<string, unknown>): void => void chrome.storage.local.set(items)

/** One of a group to pick from, with its picture, which is drawn by whoever is current at that moment. */
const tile = (group: string, value: string, name: string, look: Look, down: number, pick: () => void): [HTMLElement, HTMLInputElement] => {
  const [label, input, canvas, text] = [document.createElement('label'), document.createElement('input'), document.createElement('canvas'), document.createElement('span')]
  Object.assign(input, { type: 'radio', name: group, value })
  input.addEventListener('change', pick)
  text.textContent = name
  label.append(input, canvas, text)
  portrait(canvas, look, down)

  return [label, input]
}

// ---- What he wears ----

const [pieces, now, off] = [document.querySelector<HTMLElement>('#pieces')!, document.querySelector<HTMLCanvasElement>('#now canvas')!, document.querySelector<HTMLButtonElement>('#remove')!]
const views = document.querySelectorAll<HTMLInputElement>('#views input')
const kinds = document.querySelectorAll<HTMLInputElement>('#kinds input')
/** How much of a picture there is above his feet, for the tallest hat. */
const TALL = 40
/** The same for one without a hat. */
const LOW = 32
let worn: Look = {}
/** What is offered now, and what he would wear with each. */
let offered: [HTMLInputElement, () => Look][] = []

const isSame = (one: Look, other: Look): boolean => (['hat', 'clothes', 'accessory'] as const).every(slot => one[slot] === other[slot])
const showWorn = (): void => {
  portrait(now, worn, TALL)
  off.disabled = isSame(worn, {})
  offered.forEach(([input, look]) => (input.checked = isSame(look(), worn)))
}
const wear = (look: Look): void => {
  worn = look
  keep({ outfit: look })
  showWorn()
}
/** With something else in one place, or with nothing there, and the rest as it is. */
const mixed = (slot: Slot, id: string): Look => {
  const { [slot]: _, ...rest } = worn
  return id === '' ? rest : { ...rest, [slot]: id }
}
const offer = (): void => {
  const kind = [...kinds].find(one => one.checked)!
  const all = kind.value === 'outfits'
    ? OUTFITS.map(({ name, look }) => ({ id: name, name, look, with: () => look }))
    : [{ id: '', name: 'None' }, ...PIECES[kind.value as Slot]].map(({ id, name }) => ({ id, name, look: id === '' ? {} : { [kind.value]: id }, with: () => mixed(kind.value as Slot, id) }))
  const tiles = all.map(one => tile('piece', one.id, one.name, one.look, kind.value === 'clothes' ? LOW : TALL, () => wear(one.with())))
  offered = tiles.map(([, input], i) => [input, all[i]!.with])
  pieces.setAttribute('aria-label', kind.parentElement!.textContent!)
  pieces.replaceChildren(...tiles.map(([label]) => label))
  scrollTo(0, 0)
  showWorn()
}
const show = (): void => {
  const isOutfit = [...views].find(one => one.checked)!.value === 'outfit'
  document.querySelector<HTMLElement>('#critter')!.hidden = isOutfit
  document.querySelector<HTMLElement>('#outfit')!.hidden = !isOutfit
  // Drawn anew each time, as someone else may have been picked.
  if (isOutfit) offer()
}
views.forEach(one => one.addEventListener('change', show))
kinds.forEach(one => one.addEventListener('change', offer))
document.querySelector('#surprise')!.addEventListener('click', () => wear(surprise(worn)))
off.addEventListener('click', () => wear({}))
// It can be changed on the page as well, while this is open.
chrome.storage.onChanged.addListener(({ outfit }) => {
  if (outfit === undefined || isSame(lookFrom(outfit.newValue), worn)) return
  worn = lookFrom(outfit.newValue)
  if (!document.querySelector<HTMLElement>('#outfit')!.hidden) showWorn()
})

// ---- Who he is ----

const choices = CHARACTERS.map(({ id, name }) => {
  // Only one can be current at a time, so each is drawn right after he becomes it.
  become(id)
  const [label, input] = tile('character', id, name, {}, LOW, () => {
    become(id)
    keep({ character: id })
  })
  list.append(label)

  return input
})

void chrome.storage.local.get({ on: true, size: 'medium', character: DEFAULT, outfit: {} }).then(kept => {
  on.checked = kept.on !== false
  size.value = String(kept.size)
  const picked = become(kept.character).id
  choices.forEach(input => (input.checked = input.value === picked))
  worn = lookFrom(kept.outfit)
  show()
})
on.addEventListener('change', () => keep({ on: on.checked }))
size.addEventListener('change', () => keep({ size: size.value }))

/** Firefox lets people turn off the access to a site, or install without it. Chromium can be set to ask each time. */
const SITE = { origins: ['https://claude.ai/*'] }
const [access, reload] = ['#access', '#reload'].map(id => document.querySelector<HTMLElement>(id)!) as [HTMLElement, HTMLElement]
/** Whether a tab that was open before the access, or before the extension, still has nobody in it. */
const isAnyoneMissing = async (): Promise<boolean> => {
  const tabs = await chrome.tabs.query({ url: SITE.origins[0]!, discarded: false, status: 'complete' })
  const answers = await Promise.all(tabs.map(({ id }) => (id === undefined ? true : chrome.tabs.sendMessage(id, HERE).catch(() => false))))

  return answers.some(said => said !== true)
}
const check = async (): Promise<void> => {
  // A browser that can't say is taken to allow it.
  const isAllowed = await chrome.permissions.contains(SITE).catch(() => true)
  access.hidden = isAllowed
  reload.hidden = !isAllowed || !(await isAnyoneMissing().catch(() => false))
}
// The browser only takes this straight from a click, so nothing may come before it.
document.querySelector('#allow')!.addEventListener('click', () => void chrome.permissions.request(SITE).catch(() => false).then(check))
chrome.permissions.onAdded.addListener(() => void check())
chrome.permissions.onRemoved.addListener(() => void check())
void check()

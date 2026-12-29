/** The settings: who he is, how big, and whether he is there. */
import { frame, WIDTH } from 'upstream/scenes'
import { become, CHARACTERS, DEFAULT } from './characters'
import { HERE } from './life'
import { paintParts } from './pet'
import { originOf, OTHERS, patternOf } from './sites'
import type { Kept, Site } from './sites'

const on = document.querySelector<HTMLInputElement>('#on')!
const size = document.querySelector<HTMLSelectElement>('#size')!
const list = document.querySelector<HTMLElement>('#characters')!
document.querySelector<HTMLElement>('#version')!.textContent = `v${chrome.runtime!.getManifest().version}`
const keep = (items: Record<string, unknown>): void => void chrome.storage.local.set(items)

const choices = CHARACTERS.map(({ id, name }) => {
  const [label, input, canvas, text] = [document.createElement('label'), document.createElement('input'), document.createElement('canvas'), document.createElement('span')]
  Object.assign(input, { type: 'radio', name: 'character', value: id })
  input.addEventListener('change', () => keep({ character: id }))
  text.textContent = name
  label.append(input, canvas, text)
  list.append(label)
  // Only one can be current at a time, so each is drawn right after he becomes it.
  become(id)
  const [left, top, across, down] = [9, 16, 44, 32]
  const whole = document.createElement('canvas')
  paintParts(whole, frame('idle', 5, 0), WIDTH, 2)
  Object.assign(canvas, { width: across * 2, height: down * 2 })
  canvas.getContext('2d')?.drawImage(whole, left * 2, top * 2, across * 2, down * 2, 0, 0, across * 2, down * 2)

  return input
})

void chrome.storage.local.get({ on: true, size: 'medium', character: DEFAULT }).then(kept => {
  on.checked = kept.on !== false
  size.value = String(kept.size)
  const picked = become(kept.character).id
  choices.forEach(input => (input.checked = input.value === picked))
})
on.addEventListener('change', () => keep({ on: on.checked }))
size.addEventListener('change', () => keep({ size: size.value }))

/** Firefox lets people turn off the access to a site, or install without it. Chromium can be set to ask each time. */
const SITE = { origins: ['https://claude.ai/*'] }
const [access, reload] = ['#access', '#reload'].map(id => document.querySelector<HTMLElement>(id)!) as [HTMLElement, HTMLElement]
const address = document.querySelector<HTMLInputElement>('#address')!
const wrong = document.querySelector<HTMLElement>('#wrong')!
/** As the settings have it, and not as the browser allows it. */
let kept: Kept = {}
const isAllowed = (pattern: string | undefined): Promise<boolean> => (pattern === undefined ? Promise.resolve(false) : chrome.permissions.contains({ origins: [pattern] }).catch(() => false))

const switches = OTHERS.map(site => {
  const [label, input] = [document.createElement('label'), document.createElement('input')]
  label.className = 'row'
  Object.assign(input, { type: 'checkbox', id: `site-${site.id}` })
  label.append(site.name, input)
  document.querySelector('#others')!.append(label)
  input.addEventListener('change', () => (input.checked ? turnOn(site) : turnOff(site)))

  return { site, input }
})
const keepSites = (more: Kept): void => {
  kept = { ...kept, ...more }
  keep(kept)
}
/**
 * The browser only takes its question straight from a click, so nothing may be waited for before it. It may also close the
 * settings when it asks, so what is wanted is kept first. Without a yes from the browser that alone does nothing.
 */
const turnOn = (site: Site): void => {
  const webui = site.host === undefined ? originOf(address.value) : kept.webui
  wrong.hidden = site.host !== undefined || webui !== undefined
  if (!wrong.hidden) {
    address.focus()
    return void check()
  }
  const old = kept.webui !== webui ? patternOf(site, kept) : undefined
  keepSites({ webui, sites: { ...kept.sites, [site.id]: true } })
  const pattern = patternOf(site, kept)!
  if (old !== undefined && old !== pattern) void chrome.permissions.remove({ origins: [old] }).catch(() => false)
  void chrome.permissions.request({ origins: [pattern] }).catch(() => false).then(isYes => {
    if (!isYes) keepSites({ sites: { ...kept.sites, [site.id]: false } })
    return check()
  })
}
const turnOff = (site: Site): void => {
  const pattern = patternOf(site, kept)
  keepSites({ sites: { ...kept.sites, [site.id]: false } })
  void (pattern === undefined ? Promise.resolve(false) : chrome.permissions.remove({ origins: [pattern] }).catch(() => false)).then(check)
}
address.addEventListener('change', () => {
  const webui = switches.find(({ site }) => site.host === undefined)!
  wrong.hidden = true
  if (originOf(address.value) === kept.webui || !webui.input.checked) return
  // Another address needs a yes of its own, and only a click can ask for that.
  turnOff(webui.site)
})

type Place = { name: string; pattern: string; origin?: string }
/** Where he should be by now. */
const places = async (): Promise<Place[]> => {
  const all: Place[] = [{ name: 'claude.ai', pattern: SITE.origins[0]! }]
  for (const { site } of switches) {
    const pattern = patternOf(site, kept)
    if (kept.sites?.[site.id] === true && (await isAllowed(pattern))) all.push({ name: site.name, pattern: pattern!, ...(site.host === undefined && { origin: kept.webui! }) })
  }
  return all
}
/** Whether a tab that was open before the access, or before the extension, still has nobody in it. */
const isAnyoneMissing = async ({ pattern, origin }: Place): Promise<boolean> => {
  const tabs = await chrome.tabs.query({ url: pattern, discarded: false, status: 'complete' })
  // Something else on the same computer has nobody, and needs nobody.
  const theirs = tabs.filter(({ url }) => origin === undefined || (url !== undefined && new URL(url).origin === origin))
  const answers = await Promise.all(theirs.map(({ id }) => (id === undefined ? true : chrome.tabs.sendMessage(id, HERE).catch(() => false))))

  return answers.some(said => said !== true)
}
const check = async (): Promise<void> => {
  // A browser that can't say is taken to allow it.
  const isClaude = await chrome.permissions.contains(SITE).catch(() => true)
  access.hidden = isClaude
  for (const { site, input } of switches) input.checked = kept.sites?.[site.id] === true && (await isAllowed(patternOf(site, kept)))
  const all = (await places()).filter(({ name }) => isClaude || name !== 'claude.ai')
  const missing = (await Promise.all(all.map(async place => ((await isAnyoneMissing(place).catch(() => false)) ? [place.name] : [])))).flat()
  reload.hidden = missing.length === 0
  reload.querySelector('span')!.textContent = missing.join(' and ')
}
// The browser only takes this straight from a click, so nothing may come before it.
document.querySelector('#allow')!.addEventListener('click', () => void chrome.permissions.request(SITE).catch(() => false).then(check))
chrome.permissions.onAdded.addListener(() => void check())
chrome.permissions.onRemoved.addListener(() => void check())
void chrome.storage.local.get(['sites', 'webui']).then(found => {
  kept = found
  address.value = kept.webui ?? ''
  document.querySelector<HTMLDetailsElement>('#more')!.open = Object.values(kept.sites ?? {}).includes(true)
  return check()
})

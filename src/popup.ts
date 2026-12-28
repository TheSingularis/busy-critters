/** The settings: who he is, how big, and whether he is there. */
import { frame, WIDTH } from 'upstream/scenes'
import { become, CHARACTERS, DEFAULT } from './characters'
import { HERE } from './life'
import { paintParts } from './pet'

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

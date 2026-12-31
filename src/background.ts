/**
 * Puts him on the other sites that someone has turned on. claude.ai is in the manifest and needs none of this. Browsers forget
 * these scripts when the extension is updated, so they are put in again each time.
 */
import { OTHERS, patternOf } from './sites'
import type { Kept } from './sites'

const arrange = async (): Promise<void> => {
  const kept: Kept = await chrome.storage.local.get(['sites', 'webui'])
  const wanted = await Promise.all(OTHERS.map(async site => {
    const pattern = kept.sites?.[site.id] === true ? patternOf(site, kept) : undefined

    return pattern !== undefined && (await chrome.permissions.contains({ origins: [pattern] })) ? [{ id: site.id, matches: [pattern] }] : []
  }))
  const there = await chrome.scripting.getRegisteredContentScripts()
  if (there.length > 0) await chrome.scripting.unregisterContentScripts({ ids: there.map(({ id }) => id) })
  const scripts = wanted.flat().flatMap(({ id, matches }) => [
    { id: `${id}-tap`, matches, js: ['tap.js'], runAt: 'document_start', world: 'MAIN' },
    { id: `${id}-content`, matches, js: ['content.js'], runAt: 'document_idle' },
  ])
  if (scripts.length > 0) await chrome.scripting.registerContentScripts(scripts)
}
/** One after the other, as a change in the settings and the browser's own question often come at the same time. */
let last: Promise<unknown> = Promise.resolve()
const next = (): void => { last = last.then(arrange).catch(error => console.error('Busy Critters could not set up the other sites.', error)) }

chrome.runtime!.onInstalled.addListener(next)
chrome.runtime!.onStartup.addListener(next)
chrome.permissions.onAdded.addListener(next)
chrome.permissions.onRemoved.addListener(next)
chrome.storage.onChanged.addListener(changes => { if (changes.sites !== undefined || changes.webui !== undefined) next() })

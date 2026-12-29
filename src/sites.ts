/**
 * The sites where he may turn up, and what is known of the page of each. claude.ai is part of the extension. Every other
 * site is off until someone turns it on in the settings, and then the browser asks as well.
 *
 * When a site changes, look here first. No page access here.
 */
import type { Act } from 'upstream-types'

export type SiteId = 'claude' | 'chatgpt' | 'gemini' | 'grok' | 'webui'
export type Page = {
  /** The message box, the best sign first. */
  input: readonly string[]
  /** The button that stops an answer. Where none of these is found, its label or its picture tells. */
  stop: readonly string[]
  /** What says that an answer is being written. Where nothing does, text that grows tells. */
  writing?: string
  /** What the page reads out about the work going on. */
  status?: string
  /** Words that stand alone on the page while something goes on, in English only. */
  words?: Readonly<Record<string, Act>>
}
export type Site = {
  id: SiteId
  name: string
  /** Someone's own server has the address that they gave. */
  host: string | undefined
  /** What `tap.ts` reads a copy of. The page of a site without any is only looked at. */
  taps: readonly ('fetch' | 'WebSocket' | 'EventSource' | 'Worker' | 'SharedWorker')[]
  page: Page
}

export const CLAUDE: Site = {
  id: 'claude', name: 'claude.ai', host: 'claude.ai', taps: ['fetch', 'WebSocket', 'EventSource', 'Worker', 'SharedWorker'],
  page: {
    input: ['[data-testid="chat-input"]', 'div.ProseMirror[contenteditable="true"]'],
    stop: ['[data-testid="chat-input-stop"]', 'button[aria-label="Stop response"]'],
    writing: '[data-is-streaming="true"]',
  },
}
/** The box of a site that nobody has described well enough. */
const ANY_BOX = ['[contenteditable="true"][role="textbox"]', 'textarea']
/** In the order in which the settings list them. */
export const OTHERS: readonly Site[] = [
  {
    // Only its signed-out page was recorded, on 28 December 2026. The names for the signed-in one come from other extensions.
    id: 'chatgpt', name: 'ChatGPT', host: 'chatgpt.com', taps: [],
    page: {
      input: ['#prompt-textarea', '#mobile-composer-prompt', 'div.ProseMirror[contenteditable="true"]', ...ANY_BOX],
      stop: ['[data-testid="stop-button"]'],
      status: '[role="status"]',
      words: { 'Searching the web': 'web', 'Reconnecting...': 'stuck', 'Retrying...': 'stuck' },
    },
  },
  {
    // Never recorded. These names come from other people's scripts.
    id: 'gemini', name: 'Gemini', host: 'gemini.google.com', taps: [],
    page: { input: ['.ql-editor[contenteditable="true"]', ...ANY_BOX], stop: ['button[aria-label="Stop response"]', 'button.stop'] },
  },
  {
    // Recorded signed in, on 29 December 2026.
    id: 'grok', name: 'Grok', host: 'grok.com', taps: ['WebSocket'],
    // The first is a bot's. A question that a bot asks can have a text box of its own.
    page: { input: ['[role="textbox"].sand-prompt-field', 'div.ProseMirror[contenteditable="true"]', ...ANY_BOX], stop: ['[data-testid="composer-stop"]'], status: '[role="status"]' },
  },
  {
    // From its source code, version 0.14.3, and tried on a server of our own.
    id: 'webui', name: 'Open WebUI', host: undefined, taps: ['fetch', 'WebSocket'],
    page: { input: ['#chat-input', 'div.ProseMirror[contenteditable="true"]', ...ANY_BOX], stop: ['button[aria-label="Stop"]'] },
  },
]
const isAt = ({ host }: Site, name: string): boolean => host !== undefined && (name === host || name.endsWith(`.${host}`))
/** Whatever is none of the known ones is someone's own server: the extension is nowhere else. */
export const siteAt = (hostname: string): Site => [CLAUDE, ...OTHERS].find(site => isAt(site, hostname)) ?? OTHERS.find(({ id }) => id === 'webui')!

/** What the settings keep about them: which are on, and the address of someone's own Open WebUI. */
export type Kept = { sites?: Partial<Record<SiteId, boolean>>; webui?: string }
/** `192.168.1.5:3000/c/1` is `http://192.168.1.5:3000`. An address without a dot or a port is one at home as well. */
export const originOf = (typed: string): string | undefined => {
  const text = typed.trim()
  if (text === '') return undefined
  try {
    const isLocal = /^(localhost|[^./:]+|[\d.]+|\[[\da-f:]+\]|[^/:]+\.(local|lan|home|internal))(:\d+)?(\/|$)/i.test(text)
    const { protocol, origin, hostname } = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `${isLocal ? 'http' : 'https'}://${text}`)

    return /^https?:$/.test(protocol) && hostname !== '' && siteAt(hostname).id === 'webui' ? origin : undefined
  } catch {
    return undefined
  }
}
/** What the browser is asked for. Firefox takes no port here, so `isHere` looks at that. */
export const patternOf = ({ host }: Site, kept: Kept): string | undefined => {
  if (host !== undefined) return `https://${host}/*`
  if (kept.webui === undefined || originOf(kept.webui) === undefined) return undefined
  const { protocol, hostname } = new URL(kept.webui)

  return `${protocol}//${hostname}/*`
}
/** Whether he may be in a page of this origin. */
export const isHere = (site: Site, origin: string, kept: Kept): boolean => site.id === 'claude' || (kept.sites?.[site.id] === true && (site.host !== undefined || kept.webui === origin))

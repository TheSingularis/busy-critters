/**
 * Runs in the page itself, before the site's own code. Reads a copy of what the page is sent about the answers and
 * passes on what kind of thing is happening. No text leaves this file, nothing is sent anywhere, and the page always gets
 * its own responses untouched.
 *
 * What it reads depends on the site: `sites.ts` says so. Nothing is read on a site that is only looked at.
 *
 * On claude.ai an ordinary chat streams one answer for each request. A thread of a project or of Claude Code has one stream, or one
 * WebSocket, for all of its answers: `thread.ts` follows those. A project's page has one stream for its chat and all of its
 * threads, which `project.ts` follows.
 */
import { Bots, Grok } from './grok'
import { BACK, clear, HOST, isAnswered, NEWS, takeOver } from './life'
import { newsOf } from './news'
import type { News } from './news'
import { Project } from './project'
import { siteAt } from './sites'
import { Thread } from './thread'
import { WebUI } from './webui'

/** The version and a number made from the code itself. `scripts/build.mjs` puts it in. */
const BUILD = '__BUILD__'
const SITE = siteAt(location.hostname)
const PATH = /\/(retry_)?completion$/
/** Threads whose streams are read at once. The page may have let go of an older one without a word. */
const MOST_THREADS = 6
/** When this file started. Long after the page did, it has missed what was going on. */
const began = performance.now()
let last = 0
const readers = new Map<number, ReadableStreamDefaultReader<Uint8Array>>()
const life = new AbortController()
const { signal } = life
/** The last things that were told, and when, for `busyCritters()`. */
const told: string[] = []
/** What was told before `content.ts` was there to hear it. The page connects long before that. */
let early: News[] = []
let isHeard = false
const MOST_EARLY = 2000
/** Whether `content.ts` is there. The first time that it is, it gets all that it has missed. */
const isThere = (): boolean => {
  const is = isAnswered()
  if (is && !isHeard) {
    isHeard = true
    for (const news of early) window.postMessage({ from: NEWS, news }, location.origin)
    early = []
  }
  return is
}
const log = (what: string): void => {
  told.push(`${Math.round(performance.now() / 1000)}s ${what}`.trim())
  if (told.length > 60) told.shift()
}
const tell = (news: News): void => {
  if (signal.aborted) return
  const more = 'name' in news ? news.name : 'how' in news ? news.how : 'what' in news ? news.what : 'to' in news ? 'to' : ''
  log(`${news.isBeside ? 'beside ' : ''}${news.k} ${more}`)
  if (isHeard || isThere()) window.postMessage({ from: NEWS, news }, location.origin)
  else if (early.length < MOST_EARLY) early.push(news)
}

const urlOf = (input: unknown): URL | undefined => {
  try {
    return new URL(input instanceof Request ? input.url : String(input), location.href)
  } catch {
    return undefined
  }
}
const isTheirs = ({ hostname, host }: URL): boolean => (SITE.id === 'claude' ? /(^|\.)(claude\.ai|claude\.com|anthropic\.com)$/.test(hostname) : host === location.host)

/** What came through each connection, by kind and number alone, for `busyCritters()`. */
const seen = new Map<string, Record<string, number>>()
/** An address without anything that says whose it is. */
const plain = (path: string): string => path.replace(/[^/]*\d[^/]*|[^/]{25,}/g, part => (/^v\d$/.test(part) ? part : ':id'))
const note = (how: string, url: URL, kind: string): void => {
  // Connectors' own, which say nothing of any chat.
  if (/\/mcp\//.test(url.pathname)) return
  const key = `${how} ${url.hostname}${plain(url.pathname)}`
  const kinds = seen.get(key) ?? {}
  if (seen.size < 80) seen.set(key, kinds)
  if (kind in kinds || Object.keys(kinds).length < 40) kinds[kind] = (kinds[kind] ?? 0) + 1
}
/** Words that only ever say what kind of thing something is. */
const KINDS = /^(type|kind|tool|tool_name|status|state|reason|direction)$/
/** What something is made of: the names of its fields and what kind of value each has, but no value that anyone wrote. */
const shapeOf = (value: unknown, key = '', isTool = false, depth = 0): string => {
  if (Array.isArray(value)) return `[${value.slice(-3).map(one => shapeOf(one, key === 'tools' ? 'tool' : '', key === 'tools', depth + 1)).join()}]`
  if (typeof value === 'string') {
    if ((KINDS.test(key) || (isTool && key === 'name')) && /^[\w.:-]{1,60}$/.test(value)) return `'${value}'`
    return value === '' ? "''" : 'text'
  }
  if (typeof value !== 'object' || value === null) return typeof value === 'number' ? 'number' : String(value)
  if (depth > 4) return '{…}'

  return `{${Object.entries(value).slice(0, 40).map(([name, one]) => `${/^[a-z_]{1,40}$/i.test(name) ? name : ':id'}:${shapeOf(one, name, isTool, depth + 1)}`).join()}}`
}
const kindOf = (event: any): string => {
  const inner = event?.payload ?? event?.data ?? event?.event
  const names = [event?.type ?? event?.event_type, event?.subtype, inner?.type, inner?.subtype].filter(name => typeof name === 'string' && /^[\w.:-]{1,60}$/.test(name))

  return names.length > 0 ? names.join(' ') : `{${Object.keys(event ?? {}).filter(key => /^[a-z_]{1,40}$/i.test(key)).slice(0, 8).join()}}`
}
/** Whatever a note has on agents or tasks, by its shape. */
const agentsIn = (value: unknown, path = '', depth = 0): string => {
  if (typeof value !== 'object' || value === null || depth > 4) return ''
  if (Array.isArray(value)) return value.slice(0, 1).map(one => agentsIn(one, `${path}[]`, depth + 1)).join('')

  return Object.entries(value).map(([key, one]) => (/^author_|^referenced_/.test(key) || !/^[a-z_]{1,40}$/i.test(key) ? '' : /agent|task/i.test(key) ? ` ${path}${key}:${shapeOf(one, key)}` : agentsIn(one, `${path}${key}.`, depth + 1))).join('')
}
/** A project's note: its name, whose it is, and what its tools look like. */
const noteOf = (event: any): string => {
  const root = event?.thread_root_id
  const whose = root === undefined ? '' : root === null || root === '' ? ' chat' : root === threadHere() ? ' open' : ' other'
  const more = 'tools' in Object(event) ? ` ${shapeOf(Array.isArray(event.tools) ? event.tools.slice(-1) : event.tools, 'tools')}` : 'working' in Object(event) ? ` ${shapeOf(event.working)} ${shapeOf(event.reason, 'reason')}${'clear' in event ? ' clear' : ''}${'rested' in event ? ' rested' : ''}` : typeof event?.body === 'string' && event.body.startsWith('{') ? ` ${/"kind":"(\w+)"/.exec(event.body)?.[1]} ${/"direction":"(\w+)"/.exec(event.body)?.[1] ?? ''}` : ''

  return `${whose}${more}`.slice(0, 500)
}

/** Each thread by its id, or else its address, so that it stays the same one when the page connects again. */
const nameOf = ({ pathname }: URL): string => /\/(?:session|cse|ses)_(\w+)/.exec(pathname)?.[1] ?? pathname
const threads = new Map<string, Thread>()
const threadAt = (url: URL): Thread => {
  const known = threads.get(nameOf(url))
  if (known !== undefined) return known
  const thread = new Thread(++last, tell)
  threads.set(nameOf(url), thread)

  return thread
}
/** The thread that a project's page shows, which its address names. */
const threadHere = (): string | undefined => /\bcmsg_\w+/.exec(location.href)?.[0]
const projects = new Map<string, Project>()
const projectAt = ({ pathname }: URL): Project => {
  const known = projects.get(pathname)
  if (known !== undefined) return known
  const project = new Project(++last, ++last, tell, threadHere)
  projects.set(pathname, project)
  const looking = setInterval(() => project.look(), 500)
  signal.addEventListener('abort', () => clearInterval(looking))

  return project
}
const CHANNEL = /\/channels\/[^/]+\/messages\/stream$/

type Reading = { path: string; reader: ReadableStreamDefaultReader<Uint8Array>; thread: Thread | Project }
/** The connections that are being read, the oldest first. */
let readings: Reading[] = []
const isRead = (path: string): boolean => readings.some(one => one.path === path)
const letGoOf = (one: Reading): void => {
  readings = readings.filter(other => other !== one)
  void one.reader.cancel().catch(() => undefined)
  if (isRead(one.path)) return
  log('(connection gone)')
  one.thread.close()
}
/** A project's page may have more than one connection to the same address at once, and each may be told other things. */
const MOST_ALIKE = 3
const readThread = (path: string, reader: Reading['reader'], thread: Reading['thread']): void => {
  if (!isRead(path)) {
    log('(connected)')
    thread.open()
  }
  readings.push({ path, reader, thread })
  const alike = readings.filter(one => one.path === path)
  if (alike.length > (thread instanceof Project ? MOST_ALIKE : 1)) letGoOf(alike[0]!)
  if (readings.length > MOST_THREADS) letGoOf(readings[0]!)
}
/** What went wrong here while a note was read. The report has it, as the page must not notice. */
const wrong = (url: URL, name: string, error: unknown): void => note('stream', url, `${name.trim()} FAILED ${String(error).slice(0, 160)}`)

const follow = async (id: number, url: URL, copy: Response, isKnown: boolean): Promise<void> => {
  const reader = copy.body?.getReader()
  if (reader === undefined) return
  readers.set(id, reader)
  const decoder = new TextDecoder()
  let rest = ''
  let isStarted = isKnown
  let thread: Thread | Project | undefined
  let how: Extract<News, { k: 'end' }>['how'] = 'cut'
  let name = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const lines = (rest + decoder.decode(value, { stream: true })).split(/\r\n|\n|\r/)
      rest = lines.pop() ?? ''
      for (const line of lines) {
        if (line.startsWith('event:')) name = `${line.slice(6).trim().slice(0, 40)} `
        if (!line.startsWith('data:')) continue
        // Words of the answer make up nearly all of it, and don't matter here.
        if (thread === undefined && line.includes('"content_block_delta"')) continue
        let event: any
        try {
          event = JSON.parse(line.slice(5))
        } catch {
          note('stream', url, `${name}(not JSON)`)
          continue
        }
        if (!CHANNEL.test(url.pathname)) note('stream', url, name + kindOf(event))
        else {
          note('stream', url, name.trim() + noteOf(event))
          const agents = agentsIn(event)
          if (agents !== '') note('agents', url, `${name.trim()}${agents}`.slice(0, 500))
          const project = projectAt(url)
          if (thread === undefined) {
            thread = project
            readers.delete(id)
            readThread(url.pathname, reader, thread)
            note('stream', url, `(opened with ${[...url.searchParams.keys()].join() || 'nothing'}, ${readings.filter(one => one.path === url.pathname).length} at once)`)
          }
          try {
            project.hear(event)
          } catch (error) {
            wrong(url, name, error)
          }
          continue
        }
        if (!isStarted && threadAt(url).hear(event)) {
          if (thread !== undefined) continue
          thread = threadAt(url)
          readers.delete(id)
          readThread(url.pathname, reader, thread)
        }
        if (thread !== undefined) continue
        // Some other stream of the page's, until it turns out to be an answer.
        if (!isStarted && event?.type === 'message_start') {
          isStarted = true
          tell({ k: 'start', id })
        }
        if (!isStarted) continue
        if (event?.type === 'message_stop') how = 'done'
        else if (event?.type === 'error') how = event.error?.type === 'rate_limit_error' ? 'limit' : 'error'
        const news = newsOf(id, event)
        if (news !== undefined) tell(news)
      }
    }
  } catch {
    how = 'cut'
  }
  readers.delete(id)
  const mine = readings.find(one => one.reader === reader)
  if (mine !== undefined) letGoOf(mine)
  if (isStarted) tell({ k: 'end', id, how })
}

/** The page's address names the chat that it shows. */
const isShown = (chat: string): boolean => location.href.includes(chat)
const looksEvery = (one: { look(): void }): void => {
  const looking = setInterval(() => one.look(), 500)
  signal.addEventListener('abort', () => clearInterval(looking))
}
/** One for the page: its connections come and go. */
const makers = {
  grok: () => new Grok(++last, tell, isShown),
  bots: () => new Bots(++last, tell, isShown),
  webui: () => new WebUI(++last, tell, isShown),
}
const made = new Map<string, unknown>()
const the = <K extends keyof typeof makers>(key: K): ReturnType<(typeof makers)[K]> => {
  const known = made.get(key) ?? makers[key]()
  if (!made.has(key)) {
    made.set(key, known)
    looksEvery(known as { look(): void })
  }
  return known as ReturnType<(typeof makers)[K]>
}

type Page = Window & typeof globalThis
/** Puts ours in the place of something of the page's, until this file leaves. */
const replace = <K extends 'fetch' | 'WebSocket' | 'EventSource' | 'Worker' | 'SharedWorker'>(key: K, wrap: (theirs: Page[K]) => Page[K]): void => {
  const theirs: Page[K] = window[key]
  if (typeof theirs !== 'function' || !(SITE.taps as readonly string[]).includes(key)) return
  const ours = wrap(theirs)
  window[key] = ours
  signal.addEventListener('abort', () => {
    // Where the page has wrapped it since, ours stays inside that and only passes things on.
    if (window[key] === ours) window[key] = theirs
  })
}

replace('fetch', theirs => new Proxy(theirs, {
  apply(fetch, self, args: Parameters<typeof window.fetch>) {
    const asked: Promise<Response> = Reflect.apply(fetch, self, args)
    if (signal.aborted) return asked
    try {
      const [input, init] = args
      const url = urlOf(input)
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
      if (url === undefined || !isTheirs(url)) return asked
      if (SITE.id === 'webui') {
        if (method === 'GET' && WebUI.asksForChildren(url.pathname)) void asked.then(response => (response.ok && !signal.aborted ? response.clone().json() : undefined)).then(all => the('webui').hearChildren(url.pathname, all)).catch(() => undefined)
        return asked
      }
      const isKnown = url.origin === location.origin && method === 'POST' && PATH.test(url.pathname)
      const id = ++last
      if (isKnown) tell({ k: 'start', id })

      return asked.then(
        response => {
          if (signal.aborted) return response
          try {
            const kind = response.headers.get('content-type')?.split(';')[0] ?? 'nothing'
            // Those are how the page may get its news. The rest is of no use in a report.
            if (!/^(text\/(html|css|javascript|plain)|application\/json|image\/|font\/)/.test(kind)) note(`fetch ${method}`, url, kind)
            if (response.headers.get('content-type')?.includes('event-stream') === true) void follow(id, url, response.clone(), isKnown)
            else if (isKnown) tell({ k: 'end', id, how: response.status === 429 ? 'limit' : response.ok ? 'done' : 'error' })
          } catch {
            if (isKnown) tell({ k: 'end', id, how: 'cut' })
          }
          return response
        },
        (error: unknown) => {
          if (isKnown) tell({ k: 'end', id, how: (error as Error | undefined)?.name === 'AbortError' ? 'cut' : 'offline' })
          throw error
        },
      )
    } catch {
      return asked
    }
  },
}))

/** The same for the other sites, which have one connection for all of their chats. */
const listenElsewhere = (how: string, source: EventTarget, url: URL): void => {
  const key = SITE.id === 'webui' ? 'webui' : url.pathname.startsWith('/ws/mgw/') ? 'grok' : url.pathname.startsWith('/ws/bot/') ? 'bots' : undefined
  if (key === undefined) return
  source.addEventListener('message', event => {
    const { data } = event as MessageEvent<unknown>
    if (typeof data !== 'string') return
    if (key === 'webui') {
      const isHeard = the(key).hear(data)
      if (isHeard) note(how, url, 'event')
      return
    }
    try {
      const message = JSON.parse(data)
      note(how, url, key === 'grok' ? String(message?.event?.type) : String(message?.params?.channel ?? 'result'))
      the(key).hear(message)
    } catch (error) {
      note(how, url, `FAILED ${(error as Error).name}`)
    }
  }, { signal })
  if (key !== 'webui') return
  source.addEventListener('open', () => the(key).open(), { signal })
  source.addEventListener('close', () => the(key).close(), { signal })
}
/** What comes in on a connection that stays open, one message at a time. */
const listen = (how: string, source: EventTarget, address: unknown): void => {
  const url = urlOf(address)
  if (url === undefined || !isTheirs(url)) return
  if (SITE.id !== 'claude') return listenElsewhere(how, source, url)
  let thread: Thread | undefined
  const hear = (event: Event): void => {
    const { data } = event as MessageEvent<unknown>
    if (typeof data !== 'string') return note(how, url, `(${Object.prototype.toString.call(data).slice(8, -1)})`)
    for (const line of data.split('\n')) {
      if (!line.startsWith('{')) continue
      let message: any
      try {
        message = JSON.parse(line)
      } catch {
        continue
      }
      note(how, url, kindOf(message))
      const one = threadAt(url)
      if (!one.hear(message) || thread !== undefined) continue
      thread = one
      thread.open()
    }
  }
  // Events that the server gives a name only go to those who ask for it.
  for (const name of ['message', 'client_event', 'event', 'ephemeral_event']) source.addEventListener(name, hear, { signal })
  source.addEventListener('open', () => thread?.open(), { signal })
  for (const name of ['close', 'error']) source.addEventListener(name, () => thread?.close(), { signal })
}
const watch = <T extends typeof WebSocket | typeof EventSource>(how: string, Kind: T): T =>
  new Proxy(Kind, {
    construct(kind, args, as) {
      const made: EventTarget = Reflect.construct(kind, args, as)
      try {
        if (!signal.aborted) listen(how, made, args[0])
      } catch {
        // The page has what it asked for.
      }
      return made
    },
  })
replace('WebSocket', theirs => watch('socket', theirs))
replace('EventSource', theirs => watch('events', theirs))

// While a copy is still being read, the request can't close. So it is let go of once the page has stopped.
window.addEventListener('message', ({ source, data }) => {
  if (source !== window || data?.from !== BACK || !Array.isArray(data.letGo)) return
  for (const id of data.letGo) void readers.get(id)?.cancel().catch(() => undefined)
}, { signal })

/** A connection that a worker keeps is out of reach here, so the report has to say that there is one. */
const watchWorker = <T extends typeof Worker | typeof SharedWorker>(how: string, Kind: T): T =>
  new Proxy(Kind, {
    construct(kind, args, as) {
      const made: object = Reflect.construct(kind, args, as)
      const url = urlOf(args[0])
      if (url !== undefined) note(how, url, 'made')
      return made
    },
  })
replace('Worker', theirs => watchWorker('worker', theirs))
replace('SharedWorker', theirs => watchWorker('shared worker', theirs))

/** For whoever wants to say what he misses: `copy(busyCritters())` in the browser's console. It has kinds and numbers, and no words of any chat. */
const report = (): string => {
  const hosts = [...document.querySelectorAll<HTMLElement>(HOST)].filter(({ style }) => style.display !== 'none')
  const input = [...document.querySelectorAll('[contenteditable="true"], textarea')].at(-1)
  const buttons = [...(input?.closest('form, fieldset') ?? input?.parentElement?.parentElement?.parentElement?.parentElement)?.querySelectorAll('button') ?? []]

  return JSON.stringify({ build: BUILD, site: SITE.id, began: Math.round(began / 1000), page: plain(location.pathname), thread: threadHere() !== undefined, critters: hosts.map(({ dataset: { act, stop, helpers } }) => [act, stop, helpers]), mains: [...document.querySelectorAll('main')].map(one => one.contains(input ?? null)), marked: document.querySelectorAll('[data-is-streaming]').length, buttons: buttons.map(one => [one.getAttribute('aria-label'), one.dataset.testid]), told, seen: Object.fromEntries(seen) }, null, 1)
}

/** Leaves the page as it was. */
const leave = (): void => {
  life.abort()
  clearInterval(watching)
  if (Object.getOwnPropertyDescriptor(window, 'busyCritters')?.value === report) Reflect.deleteProperty(window, 'busyCritters')
  for (const reader of [...readers.values(), ...readings.map(one => one.reader)]) void reader.cancel().catch(() => undefined)
}
const watching = setInterval(() => {
  // Until the page is ready, nobody has come yet.
  if (!isThere() && isHeard) {
    leave()
    clear()
  }
}, 500)
takeOver(leave, signal)
// Some test builds left one that can't be replaced. Then that one stays until the page is loaded again.
Reflect.defineProperty(window, 'busyCritters', { value: report, configurable: true })

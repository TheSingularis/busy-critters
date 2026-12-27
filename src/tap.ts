/**
 * Runs in the page itself, before claude.ai's own code. Reads a copy of the reply stream and passes on what kind of thing
 * is happening. No text leaves this file, nothing is sent anywhere, and the page always gets its own response untouched.
 */
import type { News } from './brain'

const FROM = 'busy-critters'
const PATH = /\/(retry_)?completion$/
let last = 0
const readers = new Map<number, ReadableStreamDefaultReader<Uint8Array>>()
const tell = (news: News): void => window.postMessage({ from: FROM, news }, location.origin)

/** One event of the stream, by its type alone. */
const newsOf = (id: number, event: any): News | undefined => {
  if (event?.type !== 'content_block_start') return undefined
  const { type, id: tool, name, tool_use_id: of, is_error: isBad } = event.content_block ?? {}
  if (type === 'thinking' || type === 'redacted_thinking') return { k: 'thinking', id }
  if (type === 'text') return { k: 'text', id }
  if (typeof type !== 'string') return undefined
  if (type.endsWith('tool_result')) return { k: 'result', id, tool: String(of), isBad: isBad === true }
  if (type.endsWith('tool_use')) return { k: 'tool', id, tool: String(tool), name: String(name) }

  return undefined
}

const follow = async (id: number, copy: Response, isKnown: boolean): Promise<void> => {
  const reader = copy.body?.getReader()
  if (reader === undefined) return
  readers.set(id, reader)
  const decoder = new TextDecoder()
  let rest = ''
  let isStarted = isKnown
  let how: Extract<News, { k: 'end' }>['how'] = 'cut'
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const lines = (rest + decoder.decode(value, { stream: true })).split(/\r\n|\n|\r/)
      rest = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        // Words of the answer make up nearly all of it, and don't matter here.
        if (line.includes('"content_block_delta"')) continue
        let event: any
        try {
          event = JSON.parse(line.slice(5))
        } catch {
          continue
        }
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
  if (isStarted) tell({ k: 'end', id, how })
}

const urlOf = (input: unknown): URL | undefined => {
  try {
    return new URL(input instanceof Request ? input.url : String(input), location.href)
  } catch {
    return undefined
  }
}

window.fetch = new Proxy(window.fetch, {
  apply(fetch, self, args: Parameters<typeof window.fetch>) {
    const asked: Promise<Response> = Reflect.apply(fetch, self, args)
    try {
      const [input, init] = args
      const url = urlOf(input)
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
      if (url?.origin !== location.origin || !url.pathname.startsWith('/api/')) return asked
      const isKnown = method === 'POST' && PATH.test(url.pathname)
      const id = ++last
      if (isKnown) tell({ k: 'start', id })

      return asked.then(
        response => {
          try {
            if (response.headers.get('content-type')?.includes('event-stream') === true) void follow(id, response.clone(), isKnown)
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
})

// While a copy is still being read, the request can't close. So it is let go of once the page has stopped.
window.addEventListener('message', ({ source, data }) => {
  if (source !== window || data?.from !== `${FROM}-back` || !Array.isArray(data.letGo)) return
  for (const id of data.letGo) void readers.get(id)?.cancel().catch(() => undefined)
})

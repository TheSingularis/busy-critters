/** Runs the built page script against a pretend page. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import vm from 'node:vm'

const code = readFileSync(new URL('../../dist/chromium/tap.js', import.meta.url), 'utf8')
const COMPLETION = '/api/organizations/o/chat_conversations/c/completion'
/** Keeps what is asked of it to be told. */
class Socket extends EventTarget {
  heard = []
  addEventListener(name) { this.heard.push(name) }
}
const page = (answer, before, isThere = true, address = 'https://claude.ai/new') => {
  const told = []
  const [window, messages] = [new EventTarget(), new EventTarget()]
  const left = [{ style: { display: 'none' }, dataset: {}, remove: () => left.pop() }]
  const ticks = new Set()
  Object.assign(window, {
    fetch: answer,
    WebSocket: Socket,
    postMessage: data => told.push(structuredClone(data)),
    addEventListener: (name, listen, options) => (name === 'message' ? messages.addEventListener(name, ({ detail }) => listen({ source: window, data: detail }), options) : EventTarget.prototype.addEventListener.call(window, name, listen, options)),
  })
  // `content.ts`, for as long as it is there.
  const extension = new AbortController()
  const comes = () => window.addEventListener('busy-critters-ask', event => event.preventDefault(), { signal: extension.signal })
  if (isThere) comes()
  before?.(window)
  vm.runInNewContext(code, {
    window, location: new URL(address), document: { querySelectorAll: name => (name === 'busy-critters' ? [...left] : []) },
    Request, URL, TextDecoder, Proxy, Reflect, performance, setTimeout, clearTimeout, Event, AbortController, setInterval: tick => (ticks.add(tick), tick), clearInterval: tick => ticks.delete(tick),
  })
  return { window, comes, extension, told, left, ticks, tick: () => ticks.forEach(one => one()), news: () => told.map(({ news }) => news), say: data => messages.dispatchEvent(new CustomEvent('message', { detail: data })), post: (path = COMPLETION, init) => window.fetch(path, { method: 'POST', ...init }) }
}
const event = data => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`
const block = content_block => event({ type: 'content_block_start', index: 0, content_block })
const stream = (chunks, onCancel) => new Response(new ReadableStream({
  async start(to) {
    for (const chunk of chunks) {
      to.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk)
      await new Promise(done => setTimeout(done, 1))
    }
    if (onCancel === undefined) to.close()
  },
  cancel: onCancel,
}), { headers: { 'content-type': 'text/event-stream; charset=utf-8' } })
const later = (ms = 40) => new Promise(done => setTimeout(done, ms))
const WHOLE = [event({ type: 'message_start' }), block({ type: 'thinking', thinking: 'PRIVATE' }), block({ type: 'tool_use', id: 't', name: 'web_search', input: { q: 'PRIVATE' } }), block({ type: 'tool_result', tool_use_id: 't', is_error: true, content: 'PRIVATE' }), block({ type: 'text', text: 'PRIVATE' }), event({ type: 'content_block_delta', delta: { text: 'PRIVATE' } }), event({ type: 'message_stop' })]
const KINDS = ['start', 'thinking', 'tool', 'result', 'text', 'end']

describe('the page script', () => {
  test('tells what happens, in order', async () => {
    const { news, post } = page(async () => stream(WHOLE))
    await post()
    await later()
    assert.deepEqual(news().map(({ k }) => k), KINDS)
    assert.deepEqual(news().slice(2, 4), [{ k: 'tool', id: 1, tool: 't', name: 'web_search' }, { k: 'result', id: 1, tool: 't', isBad: true }])
    assert.equal(news().at(-1).how, 'done')
  })
  test('never passes on any words', async () => {
    const { told, post } = page(async () => stream(WHOLE))
    await post()
    await later()
    assert.ok(!JSON.stringify(told).includes('PRIVATE'))
  })
  test('gives the page its own response, whole', async () => {
    const original = stream(WHOLE)
    const { post } = page(async () => original)
    const got = await post()
    assert.equal(got, original)
    assert.equal(await got.text(), WHOLE.join(''))
  })
  test('manages when the stream is cut anywhere, even inside a letter', async () => {
    const bytes = new TextEncoder().encode(WHOLE.join('').replaceAll('PRIVATE', 'žluťoučký'))
    for (const size of [1, 7, 50]) {
      const { news, post } = page(async () => stream(Array.from({ length: Math.ceil(bytes.length / size) }, (_, i) => bytes.slice(i * size, (i + 1) * size))))
      await post()
      for (let i = 0; i < 100 && news().at(-1)?.k !== 'end'; i++) await later()
      assert.deepEqual(news().map(({ k }) => k), KINDS)
    }
  })
  test('gets past lines that are not JSON', async () => {
    const { news, post } = page(async () => stream(['data: {oops\n\n: ping\n\n', ...WHOLE]))
    await post()
    await later()
    assert.deepEqual(news().map(({ k }) => k), KINDS)
  })
  const ends = {
    'a stream without its last event': [async () => stream(WHOLE.slice(0, -1)), 'cut'],
    'an error in the stream': [async () => stream([event({ type: 'error', error: { type: 'overloaded_error' } })]), 'error'],
    'a limit in the stream': [async () => stream([event({ type: 'error', error: { type: 'rate_limit_error' } })]), 'limit'],
    'HTTP 429': [async () => new Response('{}', { status: 429 }), 'limit'],
    'HTTP 500': [async () => new Response('{}', { status: 500 }), 'error'],
  }
  for (const [what, [answer, how]] of Object.entries(ends)) test(`${what} ends with "${how}"`, async () => {
    const { news, post } = page(answer)
    await post()
    await later()
    assert.equal(news().at(-1).how, how)
  })
  for (const [name, how] of [['AbortError', 'cut'], ['TypeError', 'offline']]) test(`a request that fails with ${name} ends with "${how}", and the page hears of it`, async () => {
    const error = Object.assign(new Error('no'), { name })
    const { news, post } = page(async () => { throw error })
    await assert.rejects(post(), one => one === error)
    assert.equal(news().at(-1).how, how)
  })
  test('keeps what happens before the extension is ready, and then tells all of it once', async () => {
    const { news, comes, tick, post } = page(async () => stream(WHOLE), undefined, false)
    await post()
    await later()
    tick()
    assert.deepEqual(news(), [])
    comes()
    tick()
    assert.deepEqual(news().map(({ k }) => k), KINDS)
    tick()
    await post()
    await later()
    assert.deepEqual(news().map(({ k }) => k), [...KINDS, ...KINDS])
  })
  test('leaves all other requests alone', async () => {
    const { told, window } = page(async () => new Response('{}', { headers: { 'content-type': 'application/json' } }))
    await window.fetch(COMPLETION)
    await window.fetch('/api/organizations', { method: 'POST' })
    await window.fetch(`https://example.com${COMPLETION}`, { method: 'POST' })
    await window.fetch(new Request('https://claude.ai/api/other/completion/x', { method: 'POST' }))
    assert.deepEqual(told, [])
  })
  test('also knows a retry, a Request and a URL', async () => {
    for (const input of ['/api/x/retry_completion?a=1', new Request(`https://claude.ai${COMPLETION}`, { method: 'POST' }), new URL(`https://claude.ai${COMPLETION}`)]) {
      const { news, window } = page(async () => stream(WHOLE))
      await window.fetch(input, input instanceof Request ? undefined : { method: 'post' })
      await later()
      assert.equal(news().length, 6)
    }
  })
  test('follows a stream from another address once it turns out to be an answer', async () => {
    const other = page(async () => stream([event({ type: 'something' })]))
    await other.window.fetch('/api/events')
    const answer = page(async () => stream(WHOLE))
    await answer.window.fetch('/api/new_way_to_answer', { method: 'POST' })
    // On a busy computer the pieces of it take longer than usual.
    for (let i = 0; i < 50 && answer.news().at(-1)?.k !== 'end'; i++) await later()
    assert.deepEqual([other.told.length, answer.news().length], [0, 6])
  })
  describe("a project's page", () => {
    const of = (root, more) => ({ session_id: 'x', thread_root_id: root, at: 'x', ...more })
    const line = (name, data) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`
    const works = line('session_activity', of(null, { working: true }))
    /** Connections that stay open until the test is over. */
    const connect = async count => {
      const [ways, cancelled] = [[], []]
      const { window, news } = page(async () => new Response(new ReadableStream({ start: way => void ways.push(way), cancel: () => void cancelled.push(1) }), { headers: { 'content-type': 'text/event-stream' } }))
      for (let i = 0; i < count; i++) void (await window.fetch(`/v1/code/channels/chan_1/messages/stream${i > 0 ? '?view=PRIVATE' : ''}`)).body.cancel()
      return { news, cancelled, report: () => window.busyCritters(), send: async (i, text) => { ways[i].enqueue(new TextEncoder().encode(text)); await later(10) } }
    }
    const shapes = { list: [{ tool_use_id: 'a', name: 'Bash', input: 'PRIVATE' }], names: ['Bash'], byId: { a: { tool_name: 'Bash' } }, nested: [{ id: 'a', tool: { name: 'Bash' } }], words: [{ id: 'a', label: 'Ran a PRIVATE command' }] }
    for (const [what, tools] of Object.entries(shapes)) test(`its tools go all the way, and into the report, as ${what}`, async () => {
      const { news, send, report } = await connect(1)
      await send(0, works + line('session_recent_tools', of(null, { tools })))
      assert.deepEqual(news().map(({ k, name }) => [k, name]), [['start', undefined], ['tool', 'Bash']])
      assert.match(report(), /session_recent_tools chat [[{]/)
      assert.doesNotMatch(report(), /PRIVATE|FAILED/)
    })
    test('an older connection is still heard when there is another to the same address', async () => {
      const { news, send, report } = await connect(2)
      await send(0, works)
      await send(1, works)
      await send(0, line('session_recent_tools', of(null, { tools: shapes.list })))
      assert.deepEqual(news().map(({ k }) => k), ['start', 'tool'])
      assert.match(report(), /opened with view, 2 at once/)
    })
    test('but not without end', async () => {
      const { cancelled, send } = await connect(5)
      for (let i = 0; i < 5; i++) await send(i, works)
      assert.equal(cancelled.length, 2)
    })
    test('a note that goes wrong is in the report, and the next one is heard', async () => {
      const { news, send, report } = await connect(1)
      await send(0, works + line('session_recent_tools', of(null, { tools: [{ tool_use_id: 'a', name: 'Bash', status: 'x' }], text: 1 })) + 'event: odd\ndata: {PRIVATE\n\n' + line('session_activity', of(null, { working: false })))
      assert.equal(news().at(-1).k, 'end')
      assert.match(report(), /odd \(not JSON\)/)
      assert.doesNotMatch(report(), /PRIVATE/)
    })
  })
  test('lets go of a stream when it is told to, so that the request can close', async () => {
    let isClosed = false
    const { news, post, say } = page(async () => stream(WHOLE.slice(0, 2), () => { isClosed = true }))
    const got = await post()
    await later()
    void got.body.cancel()
    await later()
    assert.equal(isClosed, false)
    say({ from: 'busy-critters-back-2', letGo: [1, 99] })
    await later()
    assert.equal(isClosed, true)
    assert.equal(news().at(-1).k, 'end')
  })
  describe('once the extension is removed', () => {
    const removed = (extension, tick) => {
      tick()
      extension.abort()
      tick()
    }
    test('leaves the page as it was, and takes the drawing away', async () => {
      const fetch = async () => stream(WHOLE)
      const { window, extension, told, left, ticks, tick, post } = page(fetch)
      assert.notEqual(window.fetch, fetch)
      removed(extension, tick)
      assert.equal(window.fetch, fetch)
      assert.deepEqual([left.length, ticks.size], [0, 0])
      await post()
      await later()
      assert.deepEqual(told, [])
    })
    test('gives back the other ways to connect too, and is silent in those the page has kept', () => {
      const { window, extension, tick } = page(async () => stream(WHOLE))
      assert.equal(typeof window.busyCritters, 'function')
      const kept = window.WebSocket
      removed(extension, tick)
      assert.equal(window.WebSocket, Socket)
      assert.equal(window.busyCritters, undefined)
      const socket = new kept('wss://claude.ai/v1/sessions/ws/session_1/subscribe')
      assert.ok(socket instanceof Socket)
      assert.deepEqual(socket.heard, [])
    })
    test('lets go of a project page too', async () => {
      let isCancelled = false
      const { window, extension, ticks, tick } = page(async () => stream([`data: ${JSON.stringify({ session_id: 'x', thread_root_id: null, working: true })}\n\n`], () => { isCancelled = true }))
      void (await window.fetch('/v1/code/channels/chan_1/messages/stream')).body.cancel()
      await later()
      assert.equal(ticks.size, 2)
      removed(extension, tick)
      await later()
      assert.deepEqual([isCancelled, ticks.size], [true, 0])
    })
    test('is silent inside what the page has wrapped around it, and gives back the response', async () => {
      const original = stream(WHOLE)
      const { window, extension, told, tick, post } = page(async () => original)
      const inner = window.fetch
      window.fetch = (...args) => inner(...args)
      const wrapped = window.fetch
      removed(extension, tick)
      assert.equal(window.fetch, wrapped)
      assert.equal(await post(), original)
      await later()
      assert.deepEqual(told, [])
    })
    test('lets go of an answer that is being read, and the page still gets it', async () => {
      const { window, extension, told, tick, post } = page(async () => stream(WHOLE))
      const response = await post()
      removed(extension, tick)
      const before = told.length
      assert.equal(await response.text(), WHOLE.join(''))
      await later()
      assert.equal(told.length, before)
    })
    test('but waits as long as it takes for the extension to come', () => {
      const { left, ticks, tick } = page(async () => stream(WHOLE), undefined, false)
      for (let i = 0; i < 50; i++) tick()
      assert.deepEqual([left.length, ticks.size], [1, 1])
    })
    test('starts beside an older one that left a report which can\'t be replaced', async () => {
      const { window, news, post } = page(async () => stream(WHOLE), window => Object.defineProperty(window, 'busyCritters', { value: () => 'old' }))
      await post()
      await later()
      assert.deepEqual(news().map(({ k }) => k), KINDS)
      assert.equal(window.busyCritters(), 'old')
    })
    test('the report says which build it is from', () => {
      const { window } = page(async () => stream(WHOLE))
      assert.match(JSON.parse(window.busyCritters()).build, /^\d+\.\d+\.\d+ [0-9a-f]{7}$/)
    })
    test('makes way for a newer one at once', () => {
      const fetch = async () => stream(WHOLE)
      const { window, ticks } = page(fetch)
      window.dispatchEvent(new Event('busy-critters-over'))
      assert.deepEqual([window.fetch, ticks.size], [fetch, 0])
    })
  })
})

describe('on the other sites', () => {
  /** A connection that says what it is told to. */
  class Talking extends EventTarget {
    says(data) { this.dispatchEvent(Object.assign(new Event('message'), { data })) }
  }
  const at = (address, answer = () => Promise.resolve(new Response('{}'))) => page(answer, window => Object.assign(window, { WebSocket: Talking, EventSource: Talking }), true, address)
  for (const address of ['https://chatgpt.com/c/1', 'https://gemini.google.com/app']) test(`${new URL(address).hostname} is only looked at: nothing that it is sent is read`, async () => {
    const answer = () => Promise.resolve(stream(WHOLE))
    const { window, news } = at(address, answer)
    assert.equal(window.fetch, answer)
    assert.equal(window.WebSocket, Talking)
    assert.equal(window.EventSource, Talking)
    await window.fetch('/backend-api/f/conversation', { method: 'POST' })
    assert.deepEqual(news(), [])
  })
  test('grok.com: only its two connections for chats and bots, and no words', () => {
    const answer = () => Promise.resolve(new Response('{}'))
    const { window, news, told } = at('https://grok.com/c/conv1', answer)
    assert.equal(window.fetch, answer)
    const say = (socket, ...all) => all.forEach(one => socket.says(JSON.stringify(one)))
    const events = [{ type: 'conversation.attached', conversation: { id: 'conv1' } }, { type: 'response.created' }, { type: 'response.chunk', chunk: { tool_usage_card: { tool_usage_card_id: 'a', bash: { args: { command: 'PRIVATE' } } } } }, { type: 'response.done', response: { status: 'completed', text: 'PRIVATE' } }].map(event => ({ session_id: 's', event }))
    say(new window.WebSocket('wss://grok.com/ws/elsewhere/'), ...events)
    say(new window.WebSocket('wss://example.com/ws/mgw/'), ...events)
    assert.deepEqual(news(), [])
    const socket = new window.WebSocket('wss://grok.com/ws/mgw/')
    socket.says('not JSON PRIVATE')
    say(socket, ...events)
    assert.deepEqual(news().map(({ k }) => k), ['start', 'tool', 'end'])
    assert.doesNotMatch(JSON.stringify(told) + window.busyCritters(), /PRIVATE|conv1/)
  })
  test('an Open WebUI: its connection, and the list of what goes on in the background', async () => {
    const list = [{ id: 'x', type: 'subagent', status: 'running', title: 'PRIVATE' }]
    const { window, news, told } = at('http://tower:3000/c/chat1', () => Promise.resolve(Response.json(list)))
    new window.WebSocket('ws://tower:3000/ws/socket.io/?EIO=4').says(`42${JSON.stringify(['events', { chat_id: 'chat1', data: { type: 'chat:active', data: { active: true, title: 'PRIVATE' } } }])}`)
    assert.deepEqual(await (await window.fetch('/api/v1/chats/chat1/children')).json(), list)
    await window.fetch('/api/v1/chats/chat1')
    await later()
    assert.deepEqual(news().map(({ k }) => k), ['start', 'left'])
    assert.doesNotMatch(JSON.stringify(told) + window.busyCritters(), /PRIVATE/)
  })
  test('where he is not wanted, all of it is given back', () => {
    const { window } = at('https://grok.com/')
    assert.notEqual(window.WebSocket, Talking)
    window.dispatchEvent(new Event('busy-critters-over'))
    assert.equal(window.WebSocket, Talking)
  })
})

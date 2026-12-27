/** Runs the built page script against a pretend page. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import vm from 'node:vm'

const code = readFileSync(new URL('../../dist/chromium/tap.js', import.meta.url), 'utf8')
const COMPLETION = '/api/organizations/o/chat_conversations/c/completion'
const page = answer => {
  const told = []
  const [window, messages] = [new EventTarget(), new EventTarget()]
  const left = [{ remove: () => left.pop() }]
  const ticks = new Set()
  Object.assign(window, {
    fetch: answer,
    postMessage: data => told.push(structuredClone(data)),
    addEventListener: (name, listen, options) => (name === 'message' ? messages.addEventListener(name, ({ detail }) => listen({ source: window, data: detail }), options) : EventTarget.prototype.addEventListener.call(window, name, listen, options)),
  })
  vm.runInNewContext(code, {
    window, location: { origin: 'https://claude.ai', href: 'https://claude.ai/new' }, document: { querySelectorAll: () => [...left] },
    Request, URL, TextDecoder, Proxy, Reflect, Event, AbortController, setInterval: tick => (ticks.add(tick), tick), clearInterval: tick => ticks.delete(tick),
  })
  return { window, told, left, ticks, tick: () => ticks.forEach(one => one()), news: () => told.map(({ news }) => news), say: data => messages.dispatchEvent(new CustomEvent('message', { detail: data })), post: (path = COMPLETION, init) => window.fetch(path, { method: 'POST', ...init }) }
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
    await later()
    assert.deepEqual([other.told.length, answer.news().length], [0, 6])
  })
  test('lets go of a stream when it is told to, so that the request can close', async () => {
    let isClosed = false
    const { news, post, say } = page(async () => stream(WHOLE.slice(0, 2), () => { isClosed = true }))
    const got = await post()
    await later()
    void got.body.cancel()
    await later()
    assert.equal(isClosed, false)
    say({ from: 'busy-critters-back', letGo: [1, 99] })
    await later()
    assert.equal(isClosed, true)
    assert.equal(news().at(-1).k, 'end')
  })
  describe('once the extension is removed', () => {
    const removed = (window, tick) => {
      const life = new AbortController()
      window.addEventListener('busy-critters-ask', event => event.preventDefault(), { signal: life.signal })
      tick()
      life.abort()
      tick()
    }
    test('leaves the page as it was, and takes the drawing away', async () => {
      const fetch = async () => stream(WHOLE)
      const { window, told, left, ticks, tick, post } = page(fetch)
      assert.notEqual(window.fetch, fetch)
      removed(window, tick)
      assert.equal(window.fetch, fetch)
      assert.deepEqual([left.length, ticks.size], [0, 0])
      await post()
      await later()
      assert.deepEqual(told, [])
    })
    test('is silent inside what the page has wrapped around it, and gives back the response', async () => {
      const original = stream(WHOLE)
      const { window, told, tick, post } = page(async () => original)
      const inner = window.fetch
      window.fetch = (...args) => inner(...args)
      const wrapped = window.fetch
      removed(window, tick)
      assert.equal(window.fetch, wrapped)
      assert.equal(await post(), original)
      await later()
      assert.deepEqual(told, [])
    })
    test('lets go of an answer that is being read, and the page still gets it', async () => {
      const { window, told, tick, post } = page(async () => stream(WHOLE))
      const response = await post()
      removed(window, tick)
      const before = told.length
      assert.equal(await response.text(), WHOLE.join(''))
      await later()
      assert.equal(told.length, before)
    })
    test('but waits as long as it takes for the extension to come', () => {
      const { left, ticks, tick } = page(async () => stream(WHOLE))
      for (let i = 0; i < 50; i++) tick()
      assert.deepEqual([left.length, ticks.size], [1, 1])
    })
    test('makes way for a newer one at once', () => {
      const fetch = async () => stream(WHOLE)
      const { window, ticks } = page(fetch)
      window.dispatchEvent(new Event('busy-critters-over'))
      assert.deepEqual([window.fetch, ticks.size], [fetch, 0])
    })
  })
})

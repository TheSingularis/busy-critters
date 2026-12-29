/** A plain page with a message box, served as https://claude.ai to a browser that is told to find it here. */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const wait = ms => new Promise(done => setTimeout(done, ms))
/** Tries until it is so. Answers how it was in the end. */
export const until = async (look, isIt, ms = 8000) => {
  const end = Date.now() + ms
  for (;;) {
    const found = await look()
    if (isIt(found) || Date.now() > end) return found
    await wait(25)
  }
}
const PAGE = `<!doctype html><title>Test page</title><body style="margin:0;background:#fff;font:16px sans-serif">
<div id="box" style="position:fixed;bottom:20px;left:100px;width:700px;box-sizing:border-box;background:#eee;border:1px solid #ccc;border-radius:16px;padding:12px">
<div data-testid="chat-input" contenteditable="true" style="min-height:40px">Test</div><button id="go">Go</button></div>
<script>
window.said = []
/** All that he does, one after the other. */
window.acts = []
new MutationObserver(all => all.forEach(({ target }) => { const { act } = target.dataset; if (acts.at(-1) !== act) acts.push(act) })).observe(document, { subtree: true, attributeFilter: ['data-act'] })
addEventListener('message', ({ data }) => said.push(JSON.stringify(data)))
/** A thread, as a project or Claude Code shows it: one connection for all of its answers. */
async function follow(how, channel = 'chan_abc4') {
  if (how === 'socket') return void (window.socket = new WebSocket('wss://' + location.host + '/v1/sessions/ws/session_abc1/subscribe'))
  if (how === 'events') return void (window.events = new EventSource('/v1/code/sessions/cse_abc2/events/stream'))
  const reader = (await fetch(how === 'project' ? '/v1/code/channels/' + channel + '/messages/stream' : '/v1/code/sessions/cse_abc3/events/stream')).body.getReader()
  while (!(await reader.read()).done);
}
/** Opens a thread beside the chat, with a message box of its own. */
function beside() {
  history.replaceState(null, '', '/code/project/chan_abc4?thread=cmsg_abc')
  const [one, box] = [document.createElement('section'), document.createElement('div')]
  box.id = 'second'
  box.style.cssText = 'position:fixed;bottom:20px;left:480px;width:400px;box-sizing:border-box;background:#eee;border:1px solid #ccc;border-radius:16px;padding:12px'
  box.innerHTML = '<div data-testid="chat-input" contenteditable="true" style="min-height:40px">Test</div>'
  document.querySelector('#box').style.cssText += ';left:20px;width:440px'
  one.append(box)
  document.body.append(one)
}
/** The line of the page that says what Claude does, and its agents: how many, and those that are listed. */
function status(said, agents, listed = 0) {
  document.querySelector('#answer')?.remove()
  const answer = document.createElement('div')
  answer.id = 'answer'
  const line = text => '<div role="group"><span><span>' + said + '</span></span> <span>PRIVATE</span>' + text + '</div>'
  answer.innerHTML = '<div><div data-testid="TurnStatus"><span role="status">' + said + '</span>' + line(agents === undefined ? '' : '<span><bdi>' + agents + ' agents</bdi></span>') + '</div>' + line('').repeat(listed) + '</div>'
  document.body.append(answer)
}
/** A chat whose words come in some way that nobody knows, under a stop button with a name in another language. */
function write() {
  const [main, button] = [document.createElement('main'), document.createElement('button')]
  button.setAttribute('aria-label', 'Zastavit')
  button.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20"><path d="M6 4H14A2 2 0 0 1 16 6V14A2 2 0 0 1 14 16H6A2 2 0 0 1 4 14V6A2 2 0 0 1 6 4Z"/></svg>'
  document.querySelector('#box').append(button)
  document.body.append(main)
  let n = 0
  const timer = setInterval(() => {
    n += 1
    if (n > 25) main.append('Some more words. ')
    if (n < 60) return
    clearInterval(timer)
    button.remove()
  }, 100)
}
// As the real page does, long before the extension's own script starts.
if (location.search === '?early') void follow('project', 'chan_thinks5')
async function send(how) {
  const button = document.querySelector('#go')
  button.dataset.testid = 'chat-input-stop'
  window.got = undefined
  window.stopper = new AbortController()
  try {
    const response = await fetch('/api/organizations/o/chat_conversations/c/completion?' + how, { method: 'POST', body: '{}', signal: stopper.signal })
    window.reader = response.body.getReader()
    let text = ''
    for (const decoder = new TextDecoder();;) {
      const { done, value } = await reader.read()
      if (done) break
      text += decoder.decode(value, { stream: true })
    }
    window.got = text
  } catch (error) {
    if (error.name !== 'AbortError') throw error
  } finally {
    button.dataset.testid = 'chat-input-send'
  }
}
</script>`
/** Lifts the box above a keyboard that lies over the page, as such a page has to do itself. */
const LIFTS = "visualViewport.addEventListener('resize', () => { document.querySelector('#box').style.bottom = 20 + Math.max(0, document.documentElement.clientHeight - visualViewport.height - visualViewport.offsetTop) + 'px' })"
/**
 * The same on a phone: a message box from edge to edge, and behind it a page that counts the taps it gets. `resizes` says
 * whether the page gets smaller when the keyboard comes up, or the keyboard lies over it, as sites can choose on Android.
 */
const phone = resizes => PAGE
  .replace('<title>', `<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=${resizes ? 'resizes-content' : 'resizes-visual'}"><title>`)
  .replace('left:100px;width:700px', 'left:8px;right:8px')
  .replace('<div id="box"', '<div id="under" style="position:fixed;inset:0" onclick="taps += 1"></div><div id="box"')
  .replace('window.said = []', 'window.said = []; window.taps = 0' + (resizes ? '' : `; ${LIFTS}`))
/**
 * The other sites, with the names that `src/sites.ts` relies on. ChatGPT's and Grok's come from recordings, Gemini's do not. What
 * `work` does looks like an answer there: a button that stops, a line that says what goes on, and text that grows.
 */
const OTHERS = {
  'chatgpt.com': { box: '<textarea id="mobile-composer-prompt"></textarea>', stop: '<button aria-label="Stop generating">x</button>' },
  'gemini.google.com': { box: '<rich-textarea><div class="ql-editor" contenteditable="true"><p><br></p></div></rich-textarea>', stop: '<button aria-label="Stop response"><i>stop</i></button>' },
  'grok.com': { box: '<div role="textbox" contenteditable="true" class="tiptap ProseMirror"><p><br></p></div>', stop: '<button data-testid="composer-stop" aria-label="Stop">x</button>' },
}
export const HOSTS = Object.keys(OTHERS)
const other = ({ box, stop }) => `<!doctype html><title>Test page</title><body style="margin:0;background:#fff;font:16px sans-serif"><main></main>
<form id="box" style="position:fixed;bottom:20px;left:100px;width:700px;box-sizing:border-box;background:#eee;border:1px solid #ccc;border-radius:16px;padding:12px">${box}<span id="stop"></span></form>
<script>
window.acts = []
new MutationObserver(all => all.forEach(({ target }) => { const { act } = target.dataset; if (acts.at(-1) !== act) acts.push(act) })).observe(document, { subtree: true, attributeFilter: ['data-act'] })
const main = document.querySelector('main')
const wait = ms => new Promise(done => setTimeout(done, ms))
/** Each line is there for a while, and then the answer comes. */
async function work(...lines) {
  document.querySelector('#stop').innerHTML = ${JSON.stringify(stop)}
  for (const line of lines) {
    main.innerHTML = line
    await wait(2600)
  }
  main.innerHTML = ''
  for (let i = 0; i < 25; i++) {
    main.append('Some more words. ')
    await wait(100)
  }
  document.querySelector('#stop').innerHTML = ''
}
function connect(path) {
  window.socket = new WebSocket('wss://' + location.host + path)
}
</script>`
/** As recorded on grok.com: an answer, and one that ends with a question. */
const grok = (type, more) => ({ session_id: 's', event: { type, event_id: 'x', ...more } })
const chunk = more => grok('response.chunk', { chunk: { metadata: { phase_index: 1 }, ...more } })
const GROK = [
  [grok('session.created', { session: {} }), grok('conversation.attached', { conversation: { id: 'conv1' }, mode: 'new' }), grok('response.created', { response: { status: 'in_progress' } }), chunk({ phase_marker: { kind: 'KIND_THINKING_START' } })],
  [chunk({ tool_usage_card: { tool_usage_card_id: 'a', web_search: { args: { query: 'PRIVATE' } } } })],
  [chunk({ tool_result: { tool_call_id: 'a', web_search: { webpages: [] } } }), chunk({ tool_usage_card: { tool_usage_card_id: 'b', bash: { args: { command: 'PRIVATE' } } } })],
  [chunk({ phase_marker: { kind: 'KIND_RESPONSE_START' } }), chunk({ text: { text: 'PRIVATE', channel: 'CHANNEL_ASSISTANT_RESPONSE' } })],
  [grok('response.done', { response: { status: 'completed' } })],
]
export const GROK_ACTS = ['ponder', 'web', 'command', 'reply', 'done']
const event = data => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`
const block = content_block => event({ type: 'content_block_start', index: 0, content_block })
const STEPS = [event({ type: 'message_start', message: {} }) + block({ type: 'thinking', thinking: '' }), block({ type: 'tool_use', id: 'a', name: 'web_search' }), block({ type: 'tool_result', tool_use_id: 'a' }) + block({ type: 'tool_use', id: 'b', name: 'create_file' }), block({ type: 'tool_result', tool_use_id: 'b' }) + block({ type: 'text', text: '' }) + event({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'PRIVATE' } }), event({ type: 'message_stop' })]
export const WHOLE = STEPS.join('')
export const ACTS = ['ponder', 'web', 'code', 'reply', 'done']

/** A thread's answer, in the envelope that its events come in, with a letter out and one in. */
const message = (type, more) => ({ event_type: type, payload: { type, parent_tool_use_id: null, ...more } })
const asked = message('system', { subtype: 'status', status: 'requesting' })
const does = (id, name) => message('assistant', { message: { content: [{ type: 'tool_use', id, name, input: { text: 'PRIVATE' } }] } })
const did = id => message('user', { message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'PRIVATE' }] } })
const THREAD = [[asked], [does('a', 'Bash')], [did('a'), does('b', 'mcp__hearthbot__message_thread')], [did('b'), message('user', { message: { content: '<relay from="coordinator">PRIVATE</relay>' } })], [does('c', 'Read')], [did('c'), message('assistant', { message: { content: [{ type: 'text', text: 'PRIVATE' }] } })], [message('result', { subtype: 'success', is_error: false })]]
/** A project's stream: its chat works, and so does one of its threads. */
const of = (thread_root_id, more) => ({ session_id: 'cse_abc', thread_root_id, at: new Date().toISOString(), ...more })
/** The last three tools, as the real page is told of them. All but those that are named last are over. */
const recent = (names, running = 1) => names.map((name, i) => ({ id: `toolu_${i}${name}`, name, input: { description: 'PRIVATE' }, started_at: 'x', ...(i < names.length - running ? { status: 'completed', ended_at: 'x' } : { status: 'running' }) })).slice(-3)
const SENDS = 'mcp__hearthbot__message_thread'
const PROJECT = [
  [of(null, { working: true, turn_started_at: 'x' })],
  [of(null, { tools: recent(['Bash']) }), of('cmsg_abc', { working: true }), of('cmsg_abc', { tools: recent(['WebSearch']) })],
  [of(null, { tools: recent(['Bash', SENDS]) })],
  [of(null, { tools: recent(['Bash', SENDS, 'Read']) })],
  [of(null, { tools: recent(['Bash', SENDS, 'Read'], 0) }), of(null, { text: 'PRIVATE', tool_use_id: 'd' })],
  [of('cmsg_abc', { working: false }), of(null, { working: false, reason: 'done' })],
]
/** The chat has finished, and one of its threads only thinks. */
const THINKS = [[of(null, { working: true }), of('cmsg_abc', { working: true, reason: 'running' }), of(null, { working: false })]]
export const THREAD_ACTS = ['ponder', 'command', 'reply', 'read', 'reply', 'done']
const each = async (all, write) => {
  for (const step of all) {
    step.forEach(write)
    await wait(500)
  }
}

export const serve = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'busy-critters-'))
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'key'), '-out', join(dir, 'cert'), '-days', '2', '-subj', '/CN=claude.ai', '-addext', `subjectAltName=${['claude.ai', ...HOSTS].map(host => `DNS:${host}`).join()}`], { stdio: 'ignore' })
  const state = { closed: 0 }
  const server = createServer({ key: readFileSync(join(dir, 'key')), cert: readFileSync(join(dir, 'cert')) }, async (request, response) => {
    const found = OTHERS[request.headers.host.split(':')[0]]
    if (found !== undefined) {
      response.setHeader('content-type', 'text/html')
      return response.end(other(found))
    }
    if (request.url.startsWith('/v1/')) {
      response.setHeader('content-type', 'text/event-stream')
      return each(request.url.includes('chan_thinks') ? THINKS : request.url.includes('/channels/') ? PROJECT : THREAD, one => response.write(`event: client_event\ndata: ${JSON.stringify(one)}\n\n`))
    }
    if (!request.url.includes('/completion')) {
      response.setHeader('content-type', 'text/html')
      // As strict as such a site may be: the extension has to work without any exception made for it.
      response.setHeader('content-security-policy', "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' wss://claude.ai:*")
      if (request.url.includes('early')) {
        // The rest of the page takes its time, and the extension's own script waits for it.
        response.write(PAGE)
        await wait(1000)
        return response.end()
      }
      return response.end(request.url.includes('bare') ? '<!doctype html><title>No message box</title>' : request.url.includes('phone') ? phone(request.url.includes('resizes')) : PAGE)
    }
    if (request.url.includes('limit')) {
      response.statusCode = 429
      return response.end('{}')
    }
    response.setHeader('content-type', 'text/event-stream; charset=utf-8')
    response.on('close', () => { if (!response.writableFinished) state.closed += 1 })
    for (const step of request.url.includes('hang') ? STEPS.slice(0, 2) : STEPS) {
      response.write(step)
      await wait(400)
    }
    if (!request.url.includes('hang')) response.end()
  })
  server.on('upgrade', ({ headers, url }, socket) => {
    socket.on('error', () => undefined)
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`)
    void each(url.startsWith('/ws/mgw/') ? GROK : THREAD, one => {
      const text = Buffer.from(JSON.stringify(one))
      socket.write(Buffer.concat([text.length < 126 ? Buffer.from([0x81, text.length]) : Buffer.from([0x81, 126, text.length >> 8, text.length & 255]), text]))
    })
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  rmSync(dir, { recursive: true })
  return { state, port: server.address().port, url: `https://claude.ai:${server.address().port}/new`, close: () => { server.closeAllConnections(); server.close() } }
}

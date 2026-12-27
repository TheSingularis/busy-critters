/** A plain page with a message box, served as https://claude.ai to a browser that is told to find it here. */
import { execFileSync } from 'node:child_process'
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
addEventListener('message', ({ data }) => said.push(JSON.stringify(data)))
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
const event = data => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`
const block = content_block => event({ type: 'content_block_start', index: 0, content_block })
const STEPS = [event({ type: 'message_start', message: {} }) + block({ type: 'thinking', thinking: '' }), block({ type: 'tool_use', id: 'a', name: 'web_search' }), block({ type: 'tool_result', tool_use_id: 'a' }) + block({ type: 'tool_use', id: 'b', name: 'create_file' }), block({ type: 'tool_result', tool_use_id: 'b' }) + block({ type: 'text', text: '' }) + event({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'PRIVATE' } }), event({ type: 'message_stop' })]
export const WHOLE = STEPS.join('')
export const ACTS = ['ponder', 'web', 'code', 'reply', 'done']

export const serve = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'busy-critters-'))
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'key'), '-out', join(dir, 'cert'), '-days', '2', '-subj', '/CN=claude.ai', '-addext', 'subjectAltName=DNS:claude.ai'], { stdio: 'ignore' })
  const state = { closed: 0 }
  const server = createServer({ key: readFileSync(join(dir, 'key')), cert: readFileSync(join(dir, 'cert')) }, async (request, response) => {
    if (!request.url.includes('/completion')) {
      response.setHeader('content-type', 'text/html')
      // As strict as such a site may be: the extension has to work without any exception made for it.
      response.setHeader('content-security-policy', "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'")
      return response.end(request.url.includes('bare') ? '<!doctype html><title>No message box</title>' : PAGE)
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
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  rmSync(dir, { recursive: true })
  return { state, port: server.address().port, url: `https://claude.ai:${server.address().port}/new`, close: () => { server.closeAllConnections(); server.close() } }
}

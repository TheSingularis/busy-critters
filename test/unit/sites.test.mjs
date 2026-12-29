/** The other sites: which there are, and what is made of the news that Grok and Open WebUI send their pages. */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { actFor, Bots, Brain, CLAUDE, Grok, isHere, isLetter, originOf, OTHERS, patternOf, siteAt, WebUI } from '../../dist-dev/testing.mjs'

const webui = OTHERS.find(({ id }) => id === 'webui')
describe('sites', () => {
  test('each is known by its address, and any other is an Open WebUI', () => {
    const all = { 'claude.ai': 'claude', 'chatgpt.com': 'chatgpt', 'www.chatgpt.com': 'chatgpt', 'gemini.google.com': 'gemini', 'grok.com': 'grok', '192.168.1.5': 'webui', 'notgrok.com': 'webui', 'google.com': 'webui' }
    for (const [host, id] of Object.entries(all)) assert.equal(siteAt(host).id, id, host)
  })
  test('an address may be typed in many ways', () => {
    const all = {
      '192.168.1.5:3000': 'http://192.168.1.5:3000', ' http://tower:3000/c/1 ': 'http://tower:3000', 'localhost:8080/': 'http://localhost:8080', tower: 'http://tower', 'tower.local': 'http://tower.local',
      'chat.example.com': 'https://chat.example.com', 'HTTPS://Chat.Example.com:8443/x': 'https://chat.example.com:8443',
      '': undefined, 'not an address': undefined, 'ftp://tower': undefined, 'https://claude.ai': undefined, 'chatgpt.com': undefined,
    }
    for (const [typed, origin] of Object.entries(all)) assert.equal(originOf(typed), origin, typed)
  })
  test('the browser is asked for the one site, without a port, which Firefox does not take', () => {
    assert.equal(patternOf(OTHERS[0], {}), 'https://chatgpt.com/*')
    assert.equal(patternOf(webui, { webui: 'http://192.168.1.5:3000' }), 'http://192.168.1.5/*')
    assert.equal(patternOf(webui, {}), undefined)
  })
  test('he is only where he is wanted', () => {
    const kept = { sites: { grok: true, chatgpt: false, webui: true }, webui: 'http://tower:3000' }
    assert.equal(isHere(CLAUDE, 'https://claude.ai', {}), true)
    assert.deepEqual(OTHERS.map(site => isHere(site, 'http://tower:3000', kept)), [false, false, true, true])
    assert.equal(isHere(webui, 'http://tower:8080', kept), false)
    assert.deepEqual(OTHERS.map(site => isHere(site, 'x', {})), [false, false, false, false])
  })
})

/** Has one of them hear all of it, with the page at `at.here`. Answers what is told, and what he does. */
const follow = Kind => {
  const at = { here: '' }
  const told = []
  const acts = []
  const brain = new Brain(({ act, helpers }) => { const now = `${act} ${helpers.length}`; if (acts.at(-1) !== now) acts.push(now) }, () => 0)
  const one = new Kind(1, news => { told.push([news.k, news.name ?? news.how ?? news.what ?? news.task].filter(Boolean).join(' ')); brain.hear(news) }, id => at.here.includes(id))
  return { at, told, acts, one, take: () => told.splice(0) }
}

/** As recorded: what a session says of itself, and then an answer. */
const says = (type, more = {}, session_id = 's1') => ({ session_id, event: { type, event_id: 'x', ...more } })
const chunk = (what, session) => says('response.chunk', { chunk: { metadata: { phase_index: 1 }, ...what } }, session)
const marker = kind => chunk({ phase_marker: { kind, phase_index: 1 } })
const live = (conversation_id, streaming, more = {}) => ({ event: { type: 'conversation.live.updated', conversation_id, streaming, hitl_waiting: false, ...more } })
const attached = (id, session) => says('conversation.attached', { conversation: { id }, mode: 'new' }, session)
const card = (id, more) => chunk({ tool_usage_card: { tool_usage_card_id: id, ...more } })
const DONE = says('response.done', { response: { status: 'completed' } })
describe('Grok', () => {
  test('an answer with tools', () => {
    const { at, one, take, acts } = follow(Grok)
    at.here = 'https://grok.com/c/conv1'
    for (const event of [attached('conv1'), live('conv1', true), says('response.created'), marker('KIND_THINKING_START'), card('a', { bash: { args: { command: 'PRIVATE' } } }), card('a', { init_terminal_session: { preview_url: 'PRIVATE' } }), chunk({ tool_result: { tool_call_id: 'a' } }),
      card('b', { mcp: { tool_name: 'weather_forecast' } }), chunk({ tool_result: { tool_call_id: 'b' } }), card('c', { grok_bot: { args: { tool_name: 'bot_search_agents', query: 'PRIVATE' } } }), card('d', { write_file: { args: {} } }),
      marker('KIND_RESPONSE_START'), chunk({ text: { text: 'PRIVATE', channel: 'CHANNEL_ASSISTANT_RESPONSE' } }), live('conv1', false), DONE]) assert.equal(one.hear(event), true)
    const told = take()
    assert.deepEqual(told, ['start', 'tool bash', 'result', 'tool weather_forecast', 'result', 'tool bot_search_agents', 'tool write_file', 'result', 'result', 'text', 'end done'])
    assert.deepEqual(acts, ['ponder 0', 'command 0', 'think 0', 'web 0', 'think 0', 'read 0', 'code 0', 'think 0', 'reply 0', 'done 0'])
    // What it adds once it is over starts nothing.
    one.hear(chunk({ text: { text: 'PRIVATE', channel: 'x' } }))
    one.hear(marker('KIND_THINKING_START'))
    assert.deepEqual(take(), [])
  })
  test('results that go by other numbers than their tools end the oldest', () => {
    const { at, one, take } = follow(Grok)
    at.here = 'conv1'
    for (const event of [attached('conv1'), says('response.created'), card('a', { web_search: {} }), chunk({ tool_result: { tool_call_id: 'zzz' } })]) one.hear(event)
    assert.deepEqual(take(), ['start', 'tool web_search', 'result'])
  })
  test('more of the results of a search does not end the next one', () => {
    const { at, one, take } = follow(Grok)
    at.here = 'conv1'
    for (const event of [attached('conv1'), says('response.created'), card('a', { web_search: {} }), chunk({ tool_result: { tool_call_id: 'a' } }), card('b', { web_search: {} }), chunk({ tool_result: { tool_call_id: 'a' } })]) one.hear(event)
    assert.deepEqual(take(), ['start', 'tool web_search', 'result', 'tool web_search'])
  })
  test('a question ends the answer, and he waits until the next one', () => {
    const { at, one, acts } = follow(Grok)
    at.here = 'conv1'
    for (const event of [attached('conv1'), says('response.created'), live('conv1', true, { hitl_waiting: true }), live('conv1', false), chunk({ user_input_request: { tool_name: 'ask_user_question' } }), DONE]) one.hear(event)
    assert.equal(acts.at(-1), 'pause 0')
    for (const event of [says('response.created'), DONE]) one.hear(event)
    assert.equal(acts.at(-1), 'done 0')
  })
  test('one that is left incomplete was stopped', () => {
    const { at, one, take } = follow(Grok)
    at.here = 'conv1'
    for (const event of [attached('conv1'), says('response.created'), says('response.done', { response: { status: 'incomplete' } })]) one.hear(event)
    assert.deepEqual(take(), ['start', 'end cut'])
  })
  test('a command in the background', () => {
    const { at, one, take } = follow(Grok)
    at.here = 'conv1'
    for (const event of [attached('conv1'), says('response.created'), says('task.backgrounded', { task_id: 't' }), DONE, says('task.completed', { task_id: 't', exit_code: 1 })]) one.hear(event)
    assert.deepEqual(take(), ['start', 'left shell', 'end done', 'ended failed'])
  })
  test('only the chat that is shown counts, and one that is opened is told from where it is', () => {
    const { at, one, take } = follow(Grok)
    at.here = 'conv1'
    for (const event of [attached('conv1'), attached('conv2', 's2'), says('response.created', {}, 's2'), card('x', { bash: {} })]) one.hear(event)
    one.hear(chunk({ tool_usage_card: { tool_usage_card_id: 'x', bash: {} } }, 's2'))
    assert.deepEqual(take(), [])
    at.here = 'conv2'
    one.look()
    assert.deepEqual(take(), ['start', 'tool bash'])
    at.here = ''
    one.look()
    assert.deepEqual(take(), ['end old'])
  })
  test('when nothing streams any more and no end comes, it is over after a while', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { at, one, take } = follow(Grok)
    at.here = 'conv1'
    for (const event of [attached('conv1'), says('response.created'), live('conv1', false)]) one.hear(event)
    t.mock.timers.tick(4000)
    assert.deepEqual(take(), ['start'])
    t.mock.timers.tick(1500)
    assert.deepEqual(take(), ['end cut'])
  })
  test('an idle session that the server ends is no lost connection', () => {
    const { at, one, take } = follow(Grok)
    at.here = 'conv1'
    for (const event of [attached('conv1'), says('response.created'), DONE, says('session.ended', { reason: 'gateway_idle' })]) one.hear(event)
    assert.deepEqual(take(), ['start', 'end done'])
  })
  test('what is no event of a chat is left alone', () => {
    const { one } = follow(Grok)
    for (const given of [undefined, null, 1, {}, { event: null }, { event: {} }]) assert.equal(one.hear(given), false)
  })
})

const bot = (id, isRunning, more = {}) => ({ id, name: 'PRIVATE', isRunning, isRunningTurn: isRunning, isComposingMessage: false, currentActivity: null, awaitingUserResponse: null, ...more })
const upserted = (...all) => ({ jsonrpc: '2.0', method: 'x', params: { v: 1, channel: 'agent-upserted', event: { agent: bot(...all) } } })
describe('Grok Bot', () => {
  test('a bot thinks, uses a tool, writes and is done', () => {
    const { at, one, acts, take } = follow(Bots)
    at.here = 'https://grok.com/bot/bot1'
    for (const event of [upserted('bot1', true, { currentActivity: { kind: 'thinking' } }), upserted('bot1', true, { currentActivity: { kind: 'tool', tool: 'web_search', detail: 'PRIVATE' } }), upserted('bot1', true, { currentActivity: { kind: 'tool', tool: 'web_search', detail: 'PRIVATE' } }), upserted('bot1', true, { isComposingMessage: true }), upserted('bot1', false)]) one.hear(event)
    assert.deepEqual(take(), ['start', 'tool web_search', 'result', 'text', 'end done'])
    assert.deepEqual(acts, ['ponder 0', 'web 0', 'think 0', 'reply 0', 'done 0'])
  })
  test('the others that work are helpers, also those that did before the page was opened', () => {
    const { at, one, acts, take } = follow(Bots)
    at.here = 'https://grok.com/bot/bot1'
    one.hear({ jsonrpc: '2.0', id: 1, result: [bot('bot1', false), bot('bot2', true), bot('bot3', false)] })
    assert.equal(acts.at(-1), 'team 1')
    one.hear(upserted('bot3', true))
    assert.equal(acts.at(-1), 'team 2')
    one.hear(upserted('bot2', false))
    one.hear(upserted('bot3', false))
    assert.equal(acts.at(-1), 'idle 0')
    take()
    // An ordinary chat is no bot's.
    at.here = 'https://grok.com/c/conv1'
    one.hear(upserted('bot2', true))
    assert.deepEqual(take(), [])
  })
  test('a turn as recorded, in which nothing but its status is set', () => {
    const { at, one, take } = follow(Bots)
    at.here = '/bot/bot1'
    const status = { currentActivity: { kind: 'tool', tool: 'SetStatus', detail: 'PRIVATE' } }
    for (const event of [upserted('bot1', true), { jsonrpc: '2.0', method: 'x', params: { v: 1, channel: 'hub:turn_started', event: { agentId: 'bot1' } } }, { jsonrpc: '2.0', id: 1, result: [bot('bot1', true)] }, upserted('bot1', true, { currentActivity: { kind: 'thinking' } }), upserted('bot1', true, status), upserted('bot1', true, { ...status, isComposingMessage: true }), upserted('bot1', false), upserted('bot1', false)]) one.hear(event)
    assert.deepEqual(take(), ['start', 'tool SetStatus', 'result', 'text', 'end done'])
  })
  test('letters between bots are told once, and old ones not at all', () => {
    const { at, one, take } = follow(Bots)
    at.here = '/bot/bot1'
    const entry = (id, more, age = 0) => ({ kind: 'message', id, role: 'assistant', content: 'PRIVATE', timestampMs: Date.now() - age, ...more })
    const list = (...entries) => one.hear({ jsonrpc: '2.0', id: 1, result: { entries } })
    const [to, from] = [{ toAgent: { id: 'bot2', name: 'PRIVATE', kind: 'agent' } }, { fromAgent: { id: 'bot2', name: 'PRIVATE' } }]
    one.hear(upserted('bot1', true, { isComposingMessage: true }))
    take()
    list(entry('a', to, 3_600_000), entry('b', {}), { kind: 'send-message', id: 'c' })
    assert.deepEqual(take(), [])
    const now = [entry('d', to), entry('e', from)]
    list(...now)
    list(...now)
    assert.deepEqual(take(), ['tool send_message', 'result', 'text', 'letter'])
    // The other's own list has the same letter the other way round.
    list(entry('f', { fromAgent: { id: 'bot1' } }))
    assert.deepEqual(take(), [])
  })
  test('a connection that is soon back is not lost, and one that stays away is', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { at, one, take, acts } = follow(Bots)
    at.here = '/bot/bot1'
    one.hear(upserted('bot1', true, { currentActivity: { kind: 'tool', tool: 'web_search' } }))
    one.close()
    t.mock.timers.tick(5000)
    one.open()
    t.mock.timers.tick(60_000)
    assert.deepEqual(take(), ['start', 'tool web_search'])
    // It was done in the meantime.
    one.hear({ jsonrpc: '2.0', id: 1, result: [bot('bot1', false)] })
    assert.deepEqual(take(), ['end done'])
    one.hear(upserted('bot1', true))
    one.close()
    t.mock.timers.tick(31_000)
    assert.deepEqual(take(), ['start', 'end offline'])
    assert.equal(acts.at(-1), 'lost 0')
    one.hear({ jsonrpc: '2.0', id: 1, result: [bot('bot1', true)] })
    assert.deepEqual(take(), ['start'])
  })
  test('setting its status is no work of its own', () => assert.equal(actFor('SetStatus'), undefined))
})

/** As a real server sent it. */
const event = (type, data, chat_id = 'chat1', number = '') => `42${number}${JSON.stringify(['events', { chat_id, message_id: 'm', data: { type, data } }])}`
const part = (type, item) => event('response:completion', { type: `response.${type}`, output_index: 0, item, sequence: 1 })
const active = (is, pending_approval = false) => event('chat:active', { active: is, pending_approval })
describe('Open WebUI', () => {
  test('an answer with a tool', () => {
    const { at, one, take, acts } = follow(WebUI)
    at.here = 'http://tower:3000/c/chat1'
    for (const message of [active(true), part('output_item.added', { type: 'reasoning', id: 'r' }), event('response:completion', { type: 'response.reasoning_text.delta', delta: 'PRIVATE' }), part('output_item.added', { type: 'function_call', call_id: 'a', name: 'search_web' }), part('output_item.done', { type: 'function_call', call_id: 'a' }), part('output_item.done', { type: 'function_call_output', call_id: 'a' }),
      event('response:completion', { type: 'response.output_text.delta', delta: 'PRIVATE' }), event('response:completion', { type: 'response.output_text.delta', delta: 'PRIVATE' }), event('chat:completion', { done: true, output: [{ type: 'message' }] }), active(false)]) assert.equal(one.hear(message), true)
    assert.deepEqual(take(), ['start', 'tool search_web', 'result', 'text', 'end done'])
    assert.deepEqual(acts, ['ponder 0', 'web 0', 'think 0', 'reply 0', 'done 0'])
  })
  test('a question, and what needs a yes: he waits until it goes on', () => {
    const { at, one, acts } = follow(WebUI)
    at.here = 'chat1'
    for (const message of [active(true), part('output_item.added', { type: 'function_call', call_id: 'a', name: 'ask_user' }), active(true, true), active(false, true)]) one.hear(message)
    assert.equal(acts.at(-1), 'pause 0')
    one.hear(active(true))
    assert.notEqual(acts.at(-1), 'pause 0')
    one.hear(event('request:user_input', { questions: [] }, 'chat1', '7'))
    assert.equal(acts.at(-1), 'pause 0')
    one.hear(event('request:interaction:done', {}))
    assert.equal(acts.at(-1), 'think 0')
  })
  test('subagents and commands go on in the background, by the list that the page asks for', () => {
    const { at, one, take, acts } = follow(WebUI)
    at.here = 'chat1'
    const path = '/api/v1/chats/chat1/children'
    assert.equal(WebUI.asksForChildren(path), true)
    assert.equal(WebUI.asksForChildren('/api/v1/chats/chat1'), false)
    one.hear(active(true))
    one.hearChildren(path, [{ id: 'x', type: 'subagent', status: 'running', title: 'PRIVATE' }, { id: 'y', type: 'process', status: 'running' }, { id: 'z', type: 'timer', status: 'scheduled' }])
    one.hearChildren(path, [{ id: 'x', type: 'subagent', status: 'running' }, { id: 'y', type: 'process', status: 'done' }])
    one.hear(active(false))
    assert.equal(acts.at(-1), 'team 1')
    one.hearChildren(path, [])
    assert.equal(acts.at(-1), 'idle 0')
    assert.deepEqual(take(), ['start', 'left agent', 'left shell', 'ended completed', 'end done', 'ended completed'])
    one.hearChildren(path, { detail: 'no' })
  })
  test('the conversation is compacted', () => {
    const { at, one, take } = follow(WebUI)
    at.here = 'chat1'
    const compacts = status => event('chat:completion', { output: [{ type: 'open_webui:context_compaction', status }] })
    for (const message of [active(true), compacts('in_progress'), compacts('completed'), active(false)]) one.hear(message)
    assert.deepEqual(take(), ['start', 'compact', 'compacted', 'thinking', 'end done'])
  })
  test('failed, and stopped', () => {
    const { at, one, acts, take } = follow(WebUI)
    at.here = 'chat1'
    for (const message of [active(true), event('chat:message:error', { error: { content: 'PRIVATE' } }), active(false)]) one.hear(message)
    assert.equal(acts.at(-1), 'lost 0')
    for (const message of [active(true), event('chat:runs:cancel', undefined), active(false)]) one.hear(message)
    assert.deepEqual(take(), ['start', 'end error', 'start', 'end cut'])
  })
  test('the connection is gone, and comes back', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { at, one, acts } = follow(WebUI)
    at.here = 'chat1'
    one.hear(active(true))
    one.close()
    assert.equal(acts.at(-1), 'stuck 0')
    one.open()
    one.hear(event('response:completion', { type: 'response.output_text.delta' }))
    assert.equal(acts.at(-1), 'reply 0')
    one.close()
    one.open()
    t.mock.timers.tick(16_000)
    assert.equal(acts.at(-1), 'idle 0')
  })
  test('other chats, what others do in a shared one, and all else are left alone', () => {
    const { at, one, take } = follow(WebUI)
    at.here = 'chat1'
    one.hear(event('chat:active', { active: true }, 'chat2'))
    for (const message of ['2', '40{"sid":"x"}', '42[broken', '430[true]', '42["heartbeat",{}]', '42["events",null]', `42${JSON.stringify(['events', { chat_id: 'chat1', shared: true, data: { type: 'chat:active', data: { active: true } } }])}`]) assert.equal(one.hear(message), false, message)
    assert.deepEqual(take(), [])
  })
  test('its tools', () => {
    for (const [tool, act] of Object.entries({ delegate_task: 'team', ask_user: 'pause', execute_code: 'command', search_web: 'web', fetch_url: 'web', view_file: 'read', manage_note: 'code' })) assert.equal(actFor(tool), act, tool)
    assert.equal(isLetter('send_message'), true)
  })
})

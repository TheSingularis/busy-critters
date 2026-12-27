/** Messages as Claude Code sends them for a thread, in the envelopes that they come in. */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Thread } from '../../dist-dev/testing.mjs'

const NOW = Date.parse('2026-12-27T20:30:00Z')
const play = () => {
  const told = []
  const thread = new Thread(1, news => told.push(news), () => NOW)
  return { thread, kinds: () => told.map(({ k }) => k), told, hear: (...all) => all.map(one => thread.hear(one)) }
}
const step = { type: 'system', subtype: 'status', status: 'requesting' }
const says = (...content) => ({ type: 'assistant', parent_tool_use_id: null, message: { role: 'assistant', content } })
const answers = (...content) => ({ type: 'user', parent_tool_use_id: null, message: { role: 'user', content } })
const call = (id, name, input = { secret: 'PRIVATE' }) => ({ type: 'tool_use', id, name, input })
const result = more => ({ type: 'result', subtype: 'success', is_error: false, terminal_reason: 'completed', ...more })
const system = (subtype, more) => ({ type: 'system', subtype, ...more })
const TURN = [step, says({ type: 'thinking', thinking: 'PRIVATE' }), says(call('a', 'Bash')), answers({ type: 'tool_result', tool_use_id: 'a', is_error: false, content: 'PRIVATE' }), step, says({ type: 'text', text: 'PRIVATE' }), result({ result: 'PRIVATE' })]
const KINDS = ['start', 'thinking', 'tool', 'result', 'start', 'text', 'end']

describe('a thread', () => {
  const envelopes = {
    'as they are': one => one,
    'as a payload': payload => ({ event_type: payload.type, sequence_num: '7', payload }),
    'under the name of their kind': ({ type, ...rest }) => ({ created_at: '2026-12-27T20:29:59Z', [type]: { uuid: undefined, internal_anthropic_catchall: rest } }),
    'as data': data => ({ type: 'client_event', data: { payload: data } }),
  }
  for (const [how, wrap] of Object.entries(envelopes)) test(`a whole answer, ${how}`, () => {
    const { told, kinds, hear } = play()
    assert.ok(hear(...TURN.map(wrap)).every(Boolean))
    assert.deepEqual(kinds(), KINDS)
    assert.equal(told.at(-1).how, 'done')
    assert.doesNotMatch(JSON.stringify(told), /PRIVATE/)
  })
  test('piece by piece', () => {
    const { kinds, hear } = play()
    const piece = event => ({ type: 'stream_event', parent_tool_use_id: null, event })
    hear(piece({ type: 'message_start' }), piece({ type: 'content_block_start', content_block: { type: 'text', text: '' } }), piece({ type: 'content_block_delta', delta: { text: 'PRIVATE' } }), piece({ type: 'message_stop' }))
    assert.deepEqual(kinds(), ['start', 'text'])
  })
  test('anything else is not one', () => {
    const { told, hear } = play()
    assert.deepEqual(hear(null, 7, {}, { type: 'ping' }, { user: { name: 'x' } }, { jsonrpc: '2.0', result: { ok: true } }, { type: 'message_start' }), Array(7).fill(false))
    assert.deepEqual(told, [])
  })
  test('what is sent twice is heard once', () => {
    const { kinds, hear } = play()
    hear({ ...step, uuid: 'x' }, { ...step, uuid: 'x' })
    assert.deepEqual(kinds(), ['start'])
  })
  test('what an agent does itself is not his', () => {
    const { told, hear } = play()
    hear({ ...says(call('b', 'Bash')), parent_tool_use_id: 'a' })
    assert.deepEqual(told, [])
  })
  test('opened while a tool runs', () => {
    const { kinds, hear } = play()
    const progress = { type: 'tool_progress', tool_use_id: 'a', tool_name: 'Bash', parent_tool_use_id: null }
    hear(progress, progress)
    assert.deepEqual(kinds(), ['start', 'tool'])
  })
  const ends = [['cut', { terminal_reason: 'aborted_streaming' }], ['limit', { is_error: true, api_error_status: 429 }], ['error', { is_error: true, api_error_status: 529 }], ['cut', { subtype: 'error_max_turns', terminal_reason: 'max_turns' }]]
  for (const [how, more] of ends) test(`${JSON.stringify(more)} ends with "${how}"`, () => {
    const { told, hear } = play()
    hear(step, result(more))
    assert.equal(told.at(-1).how, how)
  })
  test('the past is not played as if it were now', () => {
    const { told, hear } = play()
    const at = '2026-12-27T19:00:00Z'
    hear({ ...answers({ type: 'text', text: '<relay from="coordinator">PRIVATE' }), created_at: at }, { ...step, created_at: at }, { ...result(), timestamp: at })
    assert.deepEqual(told.map(({ k, how }) => how ?? k), ['start', 'old'])
  })
  test('only a long silence after the connection is gone ends an answer', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { thread, told, hear } = play()
    hear(step)
    thread.close()
    t.mock.timers.tick(10_000)
    thread.open()
    t.mock.timers.tick(60_000)
    assert.equal(told.length, 1)
    thread.close()
    t.mock.timers.tick(15_000)
    assert.equal(told.at(-1).how, 'cut')
  })
})

describe('between threads', () => {
  const words = text => ({ type: 'user', message: { role: 'user', content: text } })
  const letters = {
    'from the coordinator': words('<relay from="coordinator" session="x">PRIVATE</relay>'),
    'from another session': words('<cross-session-message from="x">PRIVATE'),
    'in blocks': words([{ type: 'text', text: '\n<coordinator-relay>PRIVATE' }]),
    'that starts a thread': words('<wake reason="spawn" current-time="x">'),
    'by its origin': { ...words('PRIVATE'), origin: { kind: 'peer', from: 'x' } },
    'by a finer origin': { ...words('PRIVATE'), origin: { kind: 'task-notification', subkind: 'projects-relay' } },
  }
  for (const [what, letter] of Object.entries(letters)) test(`a letter ${what}`, () => {
    const { told, hear } = play()
    hear(letter)
    assert.deepEqual(told, [{ k: 'letter', id: 1 }])
  })
  test('what a person writes, or an agent of its own, is no letter', () => {
    const { told, hear } = play()
    hear(words('Hello'), words('What does <relay from="x"> mean?'), words('<wake reason="mention">'), { ...words('x'), origin: { kind: 'peer', from: 'x', senderTaskId: 't' } }, { ...words('x'), origin: { kind: 'task-notification' } })
    assert.deepEqual(told, [])
  })
  test('whom a message is for goes along, and what an agent is called, but nothing else of either', () => {
    const { told, hear } = play()
    hear(says(call('a', 'Agent', { name: 'mini', prompt: 'PRIVATE' }), call('b', 'SendMessage', { to: 'mini', message: 'PRIVATE' })))
    assert.deepEqual(told.slice(1), [{ k: 'tool', id: 1, tool: 'a', name: 'Agent', named: 'mini' }, { k: 'tool', id: 1, tool: 'b', name: 'SendMessage', to: 'mini' }])
  })
})

describe('in the background', () => {
  const agent = { task_id: 'x', tool_use_id: 'a', task_type: 'local_agent' }
  test('an agent that is started there', () => {
    const { told, hear } = play()
    hear(system('task_started', { ...agent, is_backgrounded: true }), system('task_notification', { task_id: 'x', status: 'failed' }))
    assert.deepEqual(told, [{ k: 'left', id: 1, task: 'x', what: 'agent', tool: 'a' }, { k: 'ended', id: 1, task: 'x', how: 'failed' }])
  })
  test('a command that moves there later', () => {
    const { told, kinds, hear } = play()
    hear(system('task_started', { task_id: 'x', tool_use_id: 'a', task_type: 'local_bash', is_backgrounded: false }))
    assert.deepEqual(told, [])
    hear(system('task_updated', { task_id: 'x', patch: { is_backgrounded: true } }), system('task_updated', { task_id: 'x', patch: { status: 'killed' } }), system('task_notification', { task_id: 'x', status: 'stopped' }))
    assert.deepEqual([kinds(), told[1].how], [['left', 'ended'], 'stopped'])
  })
  test('one that is no longer listed is over, even without a word', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { kinds, hear } = play()
    hear(system('background_tasks_changed', { tasks: [{ task_id: 'x', task_type: 'local_bash' }, { task_id: 'y', task_type: 'local_bash', ambient: true }] }), system('background_tasks_changed', { tasks: [] }))
    t.mock.timers.tick(10_000)
    assert.deepEqual(kinds(), ['left', 'ended'])
  })
  test('compaction, waiting, and trouble', () => {
    const { kinds, hear } = play()
    hear(step, system('status', { status: 'compacting' }), system('status', { status: null, compact_result: 'success' }), system('session_state_changed', { state: 'requires_action' }), system('session_state_changed', { state: 'running' }), system('api_retry', { attempt: 1 }), system('api_retry', { attempt: 2 }), system('api_retry', { attempt: 1, usage_limit: { resets_at: 1 } }))
    assert.deepEqual(kinds(), ['start', 'compact', 'compacted', 'wait', 'thinking', 'stuck', 'limit'])
  })
})

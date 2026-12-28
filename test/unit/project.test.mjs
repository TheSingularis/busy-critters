/** Notes as a project's page gets them, by the names of the fields in a report of the real one. */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Brain, Project, toolsOf } from '../../dist-dev/testing.mjs'

const NOW = Date.parse('2026-12-27T21:00:00Z')
const play = here => {
  const told = []
  const page = { here, now: NOW }
  const project = new Project(1, 2, news => { told.push(news); brain.hear(news) }, () => page.here, () => page.now)
  const brain = new Brain(() => undefined, () => 0)
  return { project, page, brain, told, kinds: () => told.map(({ k }) => k), hear: (...all) => all.forEach(one => assert.ok(project.hear(one))) }
}
const of = (root, more) => ({ session_id: 'cse_x', thread_root_id: root, at: 'x', ...more })
const starts = root => of(root, { working: true, turn_started_at: 'x' })
const stops = (root, more) => of(root, { working: false, ...more })
const uses = (root, ...tools) => of(root, { tools })
const use = (id, name, more) => ({ tool_use_id: id, name, ...more })
const row = (body, more) => ({ attached_outputs: [], attachments: [], id: 'cmsg_9', created_at: '2026-12-27T20:59:58Z', body: JSON.stringify(body), ...more })

describe('a project', () => {
  test('its chat, from start to end', () => {
    const { told, kinds, hear } = play()
    hear(starts(null), uses(null, use('a', 'Bash')), uses(null), of(null, { text: 'PRIVATE', tool_use_id: 'b' }), stops(null))
    assert.deepEqual(kinds(), ['start', 'tool', 'result', 'text', 'end'])
    assert.equal(told.at(-1).how, 'done')
    assert.doesNotMatch(JSON.stringify(told), /PRIVATE/)
  })
  test('tools in any likely form', () => {
    const one = [{ id: 'a', name: 'Bash', isOver: false }]
    assert.deepEqual(toolsOf([{ id: 'a', tool_name: 'Bash' }]), one)
    assert.deepEqual(toolsOf({ a: 'Bash' }), one)
    assert.deepEqual(toolsOf({ a: { name: 'Bash', ended_at: null } }), one)
    assert.deepEqual(toolsOf(['Bash', 'Bash']).map(({ id }) => id), ['Bash 1', 'Bash 2'])
    assert.deepEqual([{ done: true }, { status: 'completed' }, { ended_at: 'x' }].map(more => toolsOf([use('a', 'Bash', more)])[0].isOver), [true, true, true])
    assert.deepEqual(toolsOf([{ id: 'a', label: 'Ran a command' }, { id: 'b', title: 'Searched the web for PRIVATE' }, 'Read a file', { id: 'c', tool: { name: 'Edit' } }]).map(({ name }) => name), ['Bash', 'WebSearch', 'Read', 'Edit'])
    assert.deepEqual(toolsOf({ items: [use('a', 'Bash')] }), one)
    assert.deepEqual([toolsOf(3), toolsOf(null), toolsOf([{ x: 1 }])], [[], [], []])
  })
  test('the list of the real page, with two tools at once', () => {
    const { told, brain, hear } = play()
    const one = (id, name, isOver) => ({ id, name, input: {}, status: isOver ? 'completed' : 'running', started_at: 'x', ...(isOver && { ended_at: 'x' }) })
    hear(starts(null), uses(null, one('a', 'Read', true), one('b', 'Bash')), uses(null, one('a', 'Read', true), one('b', 'Bash'), one('c', 'WebSearch')))
    assert.deepEqual(told.map(({ k, name }) => name ?? k), ['start', 'Bash', 'WebSearch'])
    assert.equal(brain.now().act, 'web')
    hear(uses(null, one('b', 'Bash'), one('c', 'WebSearch', true)))
    assert.equal(brain.now().act, 'command')
    hear(uses(null, one('b', 'Bash', true), one('c', 'WebSearch', true)))
    assert.equal(brain.now().act, 'think')
  })
  describe('agents of its own', () => {
    /** As the real page tells of them: the call is over at once, only the last three tools are listed, and the agents' own are among them. */
    const at = s => new Date(NOW + s * 1000).toISOString()
    const one = (id, name, from, to) => ({ id, name, input: {}, status: to === undefined ? 'running' : 'completed', started_at: at(from), ...(to !== undefined && { ended_at: at(to) }) })
    const run = (root, count) => Array.from({ length: count }, (_, i) => [uses(root, ...last3(i, one(`a${i}`, 'Agent', i))), uses(root, ...last3(i, one(`a${i}`, 'Agent', i, i + 0.4)))]).flat()
    const last3 = (i, now) => [...Array.from({ length: i }, (_, j) => one(`a${j}`, 'Agent', j, j + 0.4)), now].slice(-3)
    test('each has a helper until it hands back', () => {
      const { brain, hear } = play()
      hear(starts(null), ...run(null, 4))
      assert.deepEqual(brain.now().helpers, [0, 1, 2, 3])
      hear(uses(null, one('b', 'Bash', 9)), uses(null, one('b', 'Bash', 9, 20), one('h1', 'SubagentHandback', 20)))
      assert.deepEqual(brain.now().helpers, [1, 2, 3])
      hear(uses(null, one('h1', 'SubagentHandback', 20, 21), one('h2', 'SubagentHandback', 21, 21.1)))
      assert.deepEqual(brain.now().helpers, [2, 3])
      hear(stops(null))
      assert.deepEqual([brain.now().act, brain.now().helpers], ['done', []])
    })
    test('one that he waits for has its helper until its call is over', () => {
      const { brain, hear } = play()
      hear(starts(null), uses(null, one('a', 'Agent', 0)))
      assert.deepEqual([brain.now().act, brain.now().helpers], ['team', [0]])
      hear(uses(null, one('a', 'Agent', 0, 60)))
      assert.deepEqual(brain.now().helpers, [])
    })
    test('one that never got going has none', () => {
      const { brain, hear } = play()
      hear(starts(null), uses(null, one('a', 'Agent', 0)), uses(null, { ...one('a', 'Agent', 0, 1), status: 'failed' }))
      assert.deepEqual(brain.now().helpers, [])
    })
    test('one that is still running as others push it off the list keeps it', () => {
      const { brain, hear } = play()
      hear(starts(null), uses(null, one('a', 'Agent', 0)), uses(null, one('b', 'Read', 1), one('c', 'Read', 1), one('d', 'Read', 1)))
      assert.deepEqual(brain.now().helpers, [0])
    })
    test('those of a thread are seen where it is open, and not in the chat', () => {
      const { page, project, brain, hear } = play()
      hear(starts('cmsg_1'), ...run('cmsg_1', 3))
      assert.deepEqual(brain.now().helpers, [0])
      page.here = 'cmsg_1'
      project.look()
      assert.equal(brain.now().helpers.length, 3)
      page.here = undefined
      project.look()
      assert.equal(brain.now().helpers.length, 1)
      hear(stops('cmsg_1'))
      assert.deepEqual(brain.now().helpers, [])
    })
  })
  test('a list that keeps what is over', () => {
    const { brain, hear } = play()
    hear(starts(null), uses(null, use('a', 'Read')), uses(null, use('a', 'Read'), use('b', 'mcp__hearthbot__message_thread')))
    assert.deepEqual([brain.now().act, brain.now().mail], ['reply', undefined])
    hear(uses(null, use('a', 'Read'), use('b', 'mcp__hearthbot__message_thread'), use('c', 'WebSearch')))
    assert.deepEqual([brain.now().act, brain.now().mail], ['web', [{ id: 1, way: 'out' }]])
  })
  test('each thread at work is a helper in the chat', () => {
    const { brain, hear } = play()
    hear(starts('cmsg_1'), starts('cmsg_2'), uses('cmsg_1', use('a', 'Bash')))
    assert.deepEqual([brain.now().act, brain.now().helpers], ['team', [0, 1]])
    hear(stops('cmsg_1'))
    assert.deepEqual(brain.now().helpers, [1])
    hear(starts(null), stops(null))
    assert.deepEqual([brain.now().act, brain.now().helpers], ['team', [1]])
    hear(stops('cmsg_2'))
    assert.deepEqual([brain.now().act, brain.now().helpers], ['idle', []])
  })
  test('beside an open thread he follows the chat as well, and the others are helpers', () => {
    const { told, brain, hear } = play('cmsg_1')
    hear(starts(null), starts('cmsg_1'), starts('cmsg_2'), uses('cmsg_1', use('b', 'Read')))
    assert.deepEqual([brain.now().act, brain.now().helpers], ['read', [0]])
    hear(stops(null))
    assert.equal(brain.now().act, 'read')
    hear(stops('cmsg_1'))
    assert.deepEqual(told.filter(({ k }) => k === 'start').map(({ id, isBeside }) => [id, isBeside]), [[1, undefined], [2, true]])
    assert.deepEqual([told.at(-1).k, brain.now().act], ['end', 'team'])
  })
  test('from one thread to another', () => {
    const { project, page, brain, hear } = play('cmsg_1')
    hear(starts('cmsg_1'), starts('cmsg_2'), uses('cmsg_2', use('a', 'WebSearch')))
    page.here = 'cmsg_2'
    project.look()
    assert.deepEqual([brain.now().act, brain.now().helpers.length], ['web', 1])
    page.here = undefined
    project.look()
    assert.deepEqual([brain.now().act, brain.now().helpers.length], ['team', 2])
  })
  test('a letter is told of once, by the tool or by the note that it leaves', () => {
    const { page, brain, hear } = play()
    const ways = () => brain.now().mail.map(({ way }) => way)
    const letter = (direction, more) => row({ kind: 'activity', tool: 'send_message', direction, content: 'PRIVATE', ...more }, { thread_root_id: 'cmsg_1', created_at: new Date(page.now).toISOString() })
    hear(starts(null), uses(null, use('a', 'mcp__hearthbot__message_thread')), uses(null), letter('received'))
    assert.deepEqual(ways(), ['out'])
    page.now += 20_000
    hear(letter('sent'), uses(null, use('b', 'mcp__hearthbot__message_thread')), uses(null))
    assert.deepEqual(ways(), ['out', 'in', 'out'])
    page.now += 20_000
    hear(letter('received', { peer_thread_id: 'cmsg_2' }))
    assert.deepEqual(ways(), ['out', 'in', 'out'])
    hear(starts('cmsg_1'), letter('received'))
    assert.deepEqual(brain.now().mail.at(-1), { id: 4, way: 'out', to: 0 })
  })
  test('the open thread has its letters the right way round', () => {
    const { brain, hear } = play('cmsg_1')
    hear(starts('cmsg_1'), row({ kind: 'activity', tool: 'send_message', direction: 'received' }, { thread_root_id: 'cmsg_1' }))
    assert.deepEqual(brain.now().mail, [{ id: 1, way: 'in' }])
  })
  test('what Claude posts shows him writing for a while', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { brain, hear } = play()
    hear(starts(null), { ...row({}), body: 'Hello', author_agent_id: 'x', thread_root_id: 'cmsg_9' })
    assert.equal(brain.now().act, 'reply')
    t.mock.timers.tick(3000)
    assert.equal(brain.now().act, 'think')
  })
  test('rows from before, from elsewhere, or that only say something are no letters', () => {
    const { told, hear } = play()
    const letter = { kind: 'activity', tool: 'send_message', direction: 'received' }
    hear(row(letter, { created_at: '2026-12-27T20:00:00Z' }), row({ kind: 'thread_started' }), { ...row({}), body: '{oops' }, { ...row({}), body: 'Hello' })
    assert.deepEqual(told, [])
  })
  test('whoever is not heard of again after the connection was gone has stopped', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { project, brain, hear } = play()
    hear(starts(null), starts('cmsg_1'))
    project.close()
    t.mock.timers.tick(10_000)
    project.open()
    hear(starts('cmsg_1'))
    t.mock.timers.tick(5000)
    assert.deepEqual([brain.now().act, brain.now().helpers], ['team', [0]])
  })
  test('a thread that only thinks keeps its helper, though the page connects again and says nothing of it', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { project, page, brain, hear } = play()
    const wait = ms => {
      for (let i = 0; i < ms; i += 1000) {
        page.now += 1000
        t.mock.timers.tick(1000)
      }
    }
    hear(starts(null), starts('cmsg_1'), stops(null))
    for (let i = 0; i < 3; i++) {
      project.close()
      wait(2000)
      project.open()
      wait(60_000)
      assert.deepEqual([brain.now().act, brain.now().helpers], ['team', [0]])
    }
    hear(starts('cmsg_1'), stops('cmsg_1'))
    assert.deepEqual([brain.now().act, brain.now().helpers], ['idle', []])
  })
  test('but not for ever, nor once its first message says that nobody works there', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { project, page, brain, hear } = play()
    hear(starts('cmsg_1'), starts('cmsg_2'))
    project.close()
    hear(row({}, { id: 'cmsg_2', body: 'Hello', thread_root_id: 'cmsg_2', thread_any_session_working: false }))
    assert.deepEqual(brain.now().helpers, [0])
    for (let i = 0; i < 50; i++) {
      page.now += 15_000
      t.mock.timers.tick(15_000)
      // The page connects again now and then, which is no word of anyone.
      if (i % 10 === 0) project.open()
    }
    assert.deepEqual([brain.now().act, brain.now().helpers], ['idle', []])
  })
  test('threads that were started at once each have a helper, before they say anything', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { page, brain, hear } = play()
    const helpers = () => brain.now().helpers.length
    const begun = (root, more) => row({ kind: 'thread_started', thread_root_id: root, session_id: 'cse_z', title: 'PRIVATE', ...more })
    hear(starts(null), begun('cmsg_1'), begun('cmsg_2'), begun('cmsg_3'), begun('cmsg_4', { standalone: true }), starts('cmsg_1'), stops(null))
    assert.deepEqual([brain.now().act, helpers()], ['team', 3])
    // Whoever is heard of goes by that from then on.
    hear(starts('cmsg_2'), stops('cmsg_2'), begun('cmsg_2'), stops('cmsg_1'))
    assert.equal(helpers(), 1)
    // One that never says a word is forgotten in the end.
    for (let i = 0; i < 50; i++) {
      page.now += 15_000
      t.mock.timers.tick(15_000)
    }
    assert.deepEqual([brain.now().act, helpers()], ['idle', 0])
  })
  test('a thread with two sessions works until both have stopped', () => {
    const { brain, hear } = play()
    const other = working => ({ ...of('cmsg_1', { working }), session_id: 'cse_y' })
    hear(starts('cmsg_1'), other(true), stops('cmsg_1'))
    assert.deepEqual(brain.now().helpers, [0])
    hear(other(false))
    assert.deepEqual(brain.now().helpers, [])
  })
  test('anything else is not one', () => {
    const { project } = play()
    assert.deepEqual([null, 1, {}, { etag: 'x' }, { type: 'message_start' }].map(one => project.hear(one)), Array(5).fill(false))
  })
})

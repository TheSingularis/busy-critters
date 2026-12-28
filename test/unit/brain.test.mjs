import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { actFor, actIn, overIn, Brain, isLetter } from '../../dist-dev/testing.mjs'

const play = () => {
  const acts = []
  const brain = new Brain(doing => acts.at(-1) !== doing.act && acts.push(doing.act), () => 0.5)
  return { brain, acts, hear: (...all) => all.forEach(news => brain.hear({ id: 1, ...news })) }
}

describe('following a stream', () => {
  test('a whole answer', () => {
    const { brain, acts, hear } = play()
    hear({ k: 'start' }, { k: 'thinking' }, { k: 'tool', tool: 'a', name: 'web_search' }, { k: 'result', tool: 'a', isBad: false }, { k: 'text' }, { k: 'end', how: 'done' })
    assert.deepEqual(acts, ['ponder', 'web', 'think', 'reply', 'done'])
    assert.equal(brain.now().computer, 2)
    assert.equal(brain.now().task, 'reply')
  })
  test('it goes back to the tool that still runs when the other is done', () => {
    const { acts, hear } = play()
    hear({ k: 'start' }, { k: 'tool', tool: 'a', name: 'bash_tool' }, { k: 'tool', tool: 'b', name: 'view' }, { k: 'result', tool: 'b', isBad: false })
    assert.deepEqual(acts, ['ponder', 'command', 'read', 'command'])
  })
  test('housekeeping tools change nothing', () => {
    const { acts, hear } = play()
    hear({ k: 'start' }, { k: 'text' }, { k: 'tool', tool: 'a', name: 'TodoWrite' }, { k: 'result', tool: 'x', isBad: false })
    assert.deepEqual(acts, ['ponder', 'reply', 'think'])
  })
  test('agents get a helper each, and one that fails is cut', () => {
    const { brain, hear } = play()
    hear({ k: 'start' }, { k: 'tool', tool: 'a', name: 'Agent' }, { k: 'tool', tool: 'b', name: 'Agent' })
    assert.deepEqual(brain.now().helpers, [0, 1])
    hear({ k: 'result', tool: 'a', isBad: true })
    assert.deepEqual([brain.now().helpers, brain.now().cut, brain.now().act], [[1], [{ id: 0, how: 'failed' }], 'team'])
  })
  test('no two agents ever share a number', () => {
    const { brain, hear } = play()
    for (let i = 0; i < 3; i++) hear({ k: 'start' }, { k: 'tool', tool: `${i}`, name: 'Agent' }, { k: 'end', how: 'done' })
    hear({ k: 'start' }, { k: 'tool', tool: 'last', name: 'Agent' })
    assert.deepEqual(brain.now().helpers, [3])
  })
  for (const [how, act] of [['done', 'done'], ['cut', 'pause'], ['limit', 'spent'], ['offline', 'lost'], ['error', 'lost']])
    test(`an answer that ends with "${how}"`, () => {
      const { acts, hear } = play()
      hear({ k: 'start' }, { k: 'text' }, { k: 'end', how })
      assert.equal(acts.at(-1), act)
    })
  test('stopped before any work, he just stands there', () => {
    const { acts, hear } = play()
    hear({ k: 'start' }, { k: 'end', how: 'cut' })
    assert.deepEqual(acts, ['ponder', 'idle'])
  })
  test('of two streams at once, only the last to end is the end', () => {
    const { acts, hear } = play()
    hear({ k: 'start' }, { k: 'start', id: 2 }, { k: 'text' }, { k: 'end', how: 'done' })
    assert.equal(acts.at(-1), 'reply')
    hear({ k: 'end', id: 2, how: 'done' })
    assert.equal(acts.at(-1), 'done')
  })
  test('news of a stream nobody knows is ignored', () => {
    const { acts, hear } = play()
    hear({ k: 'text' }, { k: 'end', how: 'done' })
    assert.deepEqual(acts, [])
  })
})

describe('threads', () => {
  const long = { k: 'start', isLong: true }
  const use = (tool, name, more) => ({ k: 'tool', tool, name, ...more })
  const ok = tool => ({ k: 'result', tool, isBad: false })
  test('a message to another thread goes out as a letter, once it has gone through', () => {
    for (const name of ['mcp__hearthbot__message_thread', 'mcp__hearthbot__message_coordinator', 'mcp__hearthbot__start_thread', 'mcp__claude-code-remote__send_message', 'SendMessage']) {
      const { brain, hear } = play()
      hear(long, use('a', name))
      assert.deepEqual([brain.now().act, brain.now().mail], ['reply', undefined], name)
      hear(ok('a'))
      assert.deepEqual([brain.now().act, brain.now().mail], ['think', [{ id: 1, way: 'out' }]], name)
    }
  })
  test('one that did not go through is no letter', () => {
    const { brain, hear } = play()
    hear(long, use('a', 'SendMessage'), { k: 'result', tool: 'a', isBad: true })
    assert.equal(brain.now().mail, undefined)
  })
  test('a message to an agent of its own goes to that helper, by name or task', () => {
    const { brain, hear } = play()
    hear(long, use('a', 'Agent', { named: 'first' }), { k: 'left', task: 'x', what: 'agent', tool: 'a' }, ok('a'), use('b', 'Agent', { named: 'second' }), { k: 'left', task: 'y', what: 'agent', tool: 'b' }, ok('b'))
    hear(use('c', 'SendMessage', { to: 'second' }), ok('c'), use('d', 'SendMessage', { to: 'x' }), ok('d'), use('e', 'SendMessage', { to: 'someone else' }), ok('e'))
    assert.deepEqual(brain.now().mail, [{ id: 1, way: 'out', to: 1 }, { id: 2, way: 'out', to: 0 }, { id: 3, way: 'out' }])
  })
  test('a letter that comes in is read at the desk, at once or as the next answer starts', () => {
    const { brain, hear } = play()
    hear({ k: 'letter' })
    assert.equal(brain.now().mail, undefined)
    hear(long)
    assert.deepEqual([brain.now().act, brain.now().mail], ['think', [{ id: 1, way: 'in' }]])
    hear({ k: 'letter' })
    assert.equal(brain.now().mail.length, 2)
  })
  test('an agent in the background stays after the answer, until it is done', () => {
    const { brain, hear } = play()
    hear(long, use('a', 'Agent'), { k: 'left', task: 'x', what: 'agent', tool: 'a' }, ok('a'))
    assert.deepEqual([brain.now().act, brain.now().helpers], ['think', [0]])
    hear({ k: 'end', how: 'done' })
    assert.deepEqual([brain.now().act, brain.now().helpers], ['team', [0]])
    hear({ k: 'ended', task: 'x', how: 'failed' })
    assert.deepEqual([brain.now().act, brain.now().helpers, brain.now().cut], ['idle', [], [{ id: 0, how: 'failed' }]])
  })
  test('a command in the background is there until the last of them ends', () => {
    const { brain, hear } = play()
    hear(long, { k: 'left', task: 'x', what: 'shell' }, { k: 'left', task: 'y', what: 'shell' }, { k: 'end', how: 'done' }, { k: 'ended', task: 'x', how: 'failed' })
    assert.deepEqual([brain.now().shell, brain.now().act], ['running', 'done'])
    hear({ k: 'ended', task: 'y', how: 'completed' })
    assert.equal(brain.now().shell, 'completed')
  })
  test('compaction, during an answer and between two', () => {
    const { brain, acts, hear } = play()
    hear({ k: 'compact' }, { k: 'compacted', isGood: false }, long, { k: 'text' }, { k: 'compact' }, { k: 'compacted', isGood: true })
    assert.deepEqual(acts, ['compact', 'idle', 'ponder', 'reply', 'compact', 'think'])
    assert.equal(brain.now().isCompacted, true)
  })
  test('it waits for the person, and for the connection', () => {
    const { acts, hear } = play()
    hear(long, use('a', 'Bash'), { k: 'wait' }, { k: 'thinking' }, { k: 'stuck' }, ok('a'), use('q', 'AskUserQuestion'))
    assert.deepEqual(acts, ['ponder', 'command', 'pause', 'command', 'stuck', 'think', 'pause'])
  })
  test('the stop button gives way to another while someone types, which ends nothing', () => {
    const { brain, acts, hear } = play()
    hear(long, { k: 'text' })
    assert.deepEqual([brain.look(true, true, 0), brain.look(false, false, 500), brain.look(false, false, 5000)], [[], [], []])
    assert.equal(acts.at(-1), 'reply')
  })
  test('words that grow on the page are a reply, when nothing else is told', () => {
    const { brain, acts, hear } = play()
    hear(long)
    for (const [isWriting, at] of [[false, 0], [true, 400], [false, 3000]]) brain.look(true, isWriting, at)
    assert.deepEqual(acts, ['ponder', 'reply', 'think'])
  })
  test('a stop button that is slow to go starts nothing new', () => {
    const { brain, acts, hear } = play()
    brain.look(true, false, 0)
    hear(long, { k: 'text' })
    brain.look(true, false, 5000)
    hear({ k: 'end', how: 'done' })
    brain.look(true, false, 5400)
    brain.look(false, false, 5800)
    assert.equal(acts.at(-1), 'done')
  })
  test('one that ended long ago is not celebrated', () => {
    const { acts, hear } = play()
    hear(long, { k: 'text' }, { k: 'end', how: 'old' })
    assert.equal(acts.at(-1), 'idle')
  })
})

describe('tools', () => {
  /** Real names, from claude.ai chats, Claude Code on the web, projects and connectors. */
  const real = {
    code: 'Edit Write NotebookEdit Artifact propose_skills present_files show_widget places_map_display_v0 recipe_display_v0 memory_user_edits mcp__Claude_Docs__batch mcp__Claude_Docs__update mcp__claude-artifacts__publish_files mcp__Google_Drive__update_file mcp__Google_Sheets__append_values mcp__gitlab__add_commit mcp__memory__memory_write mcp__Todoist__add-tasks mcp__Fastmail__create_event',
    command: 'Bash PowerShell Monitor TaskStop CronCreate RemoteTrigger mcp__claude-code-remote__add_repo mcp__claude-code-remote__create_trigger mcp__Spotify__start_playback mcp__Unraid_MCP__unraid',
    read: 'Read Grep Glob LSP Skill ToolSearch ListAgents recent_chats weather_fetch places_search fetch_sports_data mcp__hearthbot__list_threads mcp__hearthbot__read_project_chat mcp__claude-code-remote__list_events mcp__claude-artifacts__guide mcp__memory__memory_read mcp__Todoist__user-info',
    reply: 'PushNotification ReportFindings SendMessage message_compose_v1 mcp__hearthbot__post_message mcp__hearthbot__post_widget mcp__hearthbot__message_thread mcp__hearthbot__start_thread mcp__hearthbot__request_decision mcp__Fastmail__draft_email mcp__OpenMail__send_message mcp__Todoist__add-comments',
    web: 'WebFetch WebSearch launch_extended_search_task mcp__claude-in-chrome__computer mcp__claude-in-chrome__navigate',
    pause: 'AskUserQuestion ExitPlanMode ask_user_input_v0',
    team: 'Agent Task Workflow',
    undefined: 'TodoWrite TaskCreate TaskUpdate TeamCreate suggest_connectors end_conversation mcp__hearthbot__react mcp__hearthbot__update_progress_checklist mcp__hearthbot__no_reply_needed mcp__hearthbot__set_thread_resolved',
  }
  for (const [act, names] of Object.entries(real)) test(`which are ${act}`, () => assert.deepEqual(names.split(' ').filter(name => String(actFor(name)) !== act), []))
  test('mail to a person is no letter to a thread', () => assert.deepEqual(['mcp__OpenMail__send_message', 'mcp__Fastmail__send_email', 'mcp__hearthbot__post_message'].filter(isLetter), []))
  const kinds = { artifacts: 'code', create_file: 'code', str_replace: 'code', bash_tool: 'command', view: 'read', web_fetch: 'web', web_search: 'web', image_search: 'web', conversation_search: 'read', Agent: 'team', some_new_tool: 'command' }
  for (const [tool, act] of Object.entries(kinds)) test(`${tool} is ${act}`, () => assert.equal(actFor(tool), act))
})

describe('going by the page', () => {
  test('stopped there while the stream runs on', () => {
    const { brain, acts, hear } = play()
    hear({ k: 'start' }, { k: 'text' })
    assert.deepEqual([brain.look(true, true, 0), brain.look(false, false, 500), brain.look(false, false, 2000)], [[], [], [1]])
    hear({ k: 'thinking' })
    assert.equal(acts.at(-1), 'pause')
  })
  test('without a stop button the stream is enough', () => {
    const { brain, acts, hear } = play()
    hear({ k: 'start' }, { k: 'text' })
    assert.deepEqual(brain.look(false, false, 9000), [])
    assert.equal(acts.at(-1), 'reply')
  })
  test('without a stream the stop button is enough', () => {
    const { brain, acts } = play()
    for (const [isBusy, isWriting, at] of [[true, false, 0], [true, false, 1300], [true, true, 1700], [false, false, 3000], [false, false, 4300]]) brain.look(isBusy, isWriting, at)
    assert.deepEqual(acts, ['ponder', 'reply', 'done'])
  })
  test('it goes back to thinking when the words stop', () => {
    const { brain, acts } = play()
    for (const [isWriting, at] of [[false, 0], [false, 1300], [true, 1700], [false, 5000]]) brain.look(true, isWriting, at)
    assert.deepEqual(acts, ['ponder', 'reply', 'think'])
  })
  test("the page's own list of agents is enough for helpers, until something better tells of them", () => {
    const { brain, acts, hear } = play()
    for (const at of [0, 1300]) brain.look(true, false, at)
    brain.see(4)
    assert.deepEqual([brain.now().helpers, acts.at(-1)], [[0, 1, 2, 3], 'team'])
    brain.see(2)
    assert.deepEqual(brain.now().helpers, [0, 1])
    hear({ k: 'start', isLong: true }, { k: 'tool', tool: 'a', name: 'Agent' })
    brain.see(2)
    assert.deepEqual(brain.now().helpers, [4])
    hear({ k: 'end', how: 'done' })
    brain.see(0)
    assert.deepEqual([brain.now().helpers, acts.at(-1)], [[], 'done'])
  })
  test('the threads that the page lists as at work are helpers, while the stream tells of none', () => {
    const { brain, acts, hear } = play()
    const helpers = () => brain.now().helpers.length
    for (const at of [0, 2000]) brain.seeThreads(2, at)
    assert.equal(helpers(), 0)
    brain.seeThreads(2, 3000)
    assert.deepEqual([helpers(), acts.at(-1)], [2, 'team'])
    // They stay while he answers, and after.
    for (const at of [4000, 5300]) brain.look(true, false, at)
    brain.seeThreads(2, 5300)
    for (const at of [6000, 7300]) brain.look(false, false, at)
    assert.deepEqual([helpers(), acts.at(-1)], [2, 'team'])
    brain.seeThreads(1, 8000)
    assert.equal(helpers(), 1)
    // One that the stream tells of is among them, and the others stay.
    hear({ k: 'left', task: 'cmsg_1', what: 'agent' })
    brain.seeThreads(1, 8400)
    assert.equal(helpers(), 1)
    for (const at of [8500, 11_500]) brain.seeThreads(3, at)
    assert.equal(helpers(), 3)
    brain.seeThreads(1, 11_900)
    hear({ k: 'ended', task: 'cmsg_1', how: 'completed' })
    brain.seeThreads(1, 12_300)
    brain.seeThreads(0, 12_700)
    assert.equal(helpers(), 0)
  })
  test('the page says itself what Claude does, when nothing else tells', () => {
    const { brain, acts } = play()
    for (const [said, at] of [['Thinking', 0], ['Thinking', 1300], ['Running a command', 1700], ['Running a command', 2100], ['Searching the web', 2500], ['Running an agent', 2900], ['Running an agent', 4600], ['Running an agent', 5000], ['Still thinking', 5400]]) {
      const act = actIn(said)
      brain.see(act === 'team' ? 1 : 0, act)
      brain.look(true, false, at)
    }
    assert.deepEqual(acts.filter((act, i) => act !== acts[i - 1]), ['ponder', 'command', 'web', 'team', 'think'])
    brain.look(false, false, 6700)
    assert.equal(acts.at(-1), 'done')
  })
  test('what the page says counts for more than its sign that words come', () => {
    const { brain, acts } = play()
    // A run on the real page: when, what its line said, how many agents, and whether words seemed to come.
    const run = [
      [8.8, 'Musing…', 0, false, 'ponder'], [9.8, 'Musing…', 0, true, 'ponder'], [10.8, '', 0, true, 'reply'],
      [11.3, 'Running a command', 0, true, 'command'], [17.8, 'Ran for 5 seconds', 0, true, 'reply'], [18.8, 'Still thinking', 0, true, 'think'],
      [19.8, 'Searching the web', 0, true, 'web'], [20.3, 'Searched the web, ran a command', 0, true, 'web'], [21.3, 'Still thinking', 0, true, 'web'], [22, 'Still thinking', 0, true, 'think'],
      [22.3, 'Running an agent', 1, true, 'team'], [24.3, 'Running 2 agents', 2, true, 'team'], [25.8, 'Running 3 agents', 3, true, 'team'], [27.3, 'Running 4 agents', 4, true, 'team'],
      // They go on, though the page doesn't say so while Claude writes.
      [28.8, 'Searched the web, ran 4 agents, ran a command', 0, true, 'reply', 4],
      [33.3, 'Running an agent', 4, true, 'team'], [94.5, 'Running an agent', 3, false, 'team'], [114.8, 'Running an agent', 2, false, 'team'], [134.3, 'Running an agent', 1, false, 'team'],
      [154.4, 'Searched the web, ran 4 agents, ran a command', 0, true, 'reply', 1],
    ]
    run.forEach(([from, said, agents, isWriting, is, helpers = agents], i) => {
      const until = run[i + 1]?.[0] ?? 155.4
      for (let at = from; at < until; at += 0.4) {
        brain.see(agents, actIn(said), overIn(said))
        brain.look(true, isWriting, at * 1000)
      }
      if (i > 0) assert.deepEqual([acts.at(-1), brain.now().helpers.length], [is, helpers], `${from} ${said}`)
    })
    brain.see(0, actIn('Searched the web, ran 4 agents, ran a command'))
    brain.look(false, false, 155_400)
    brain.see(0)
    brain.look(false, false, 156_800)
    assert.deepEqual([acts.at(-1), brain.now().helpers.length], ['done', 0])
  })
  test('what the page only says once it is over is still shown, once', () => {
    const { brain, acts } = play()
    const run = [[7.9, 'Musing…'], [9.4, 'Musing…'], [9.9, 'Running a command'], [16.4, 'Ran for 5 seconds'], [18.4, 'Searched the web, ran a command'], [21.2, 'Running 2 agents'], [24.9, 'Searched the web, ran 2 agents, ran a command']]
    run.forEach(([from, said], i) => {
      for (let at = from; at < (run[i + 1]?.[0] ?? 28); at += 0.4) {
        brain.see(said.startsWith('Running 2') ? 2 : 0, actIn(said), overIn(said))
        brain.look(true, true, at * 1000)
      }
    })
    const told = acts.filter((act, i) => act !== acts[i - 1])
    assert.equal(told.filter(act => act === 'web').length, 1, told.join())
    assert.ok(told.indexOf('command') < told.indexOf('web') && told.indexOf('web') < told.indexOf('team'), told.join())
    assert.equal(acts.at(-1), 'reply')
  })
  test('typing hides the stop button, which stops nothing', () => {
    for (const isStream of [true, false]) {
      const { brain, acts, hear } = play()
      if (isStream) hear({ k: 'start' }, { k: 'text' })
      const look = (...all) => assert.deepEqual(brain.look(...all), [])
      for (const at of [0, 1300, 1700]) look(true, true, at)
      for (const [at, draft] of [[2100, 1], [2500, 4], [9000, 4], [60_000, 30]]) look(false, true, at, draft)
      assert.equal(acts.at(-1), 'reply')
      // Sent, or taken back, and the stop button is there again.
      for (const at of [60_400, 62_000]) look(true, true, at)
      assert.equal(acts.at(-1), 'reply')
    }
  })
  test('a draft that was there before hides nothing', () => {
    const { brain, acts, hear } = play()
    hear({ k: 'start' }, { k: 'text' })
    brain.look(true, true, 0, 9)
    brain.look(false, false, 5000, 9)
    assert.deepEqual(brain.look(false, false, 6300, 9), [1])
    assert.equal(acts.at(-1), 'pause')
  })
  test('by the page alone, a draft is no reason to go on for ever', () => {
    const { brain, acts } = play()
    for (const [isBusy, at, draft] of [[true, 0, 0], [true, 1300, 0], [false, 1700, 3], [false, 100_000, 3]]) brain.look(isBusy, false, at, draft)
    assert.equal(acts.at(-1), 'ponder')
    brain.look(false, false, 122_000, 3)
    assert.equal(acts.at(-1), 'done')
  })
  test('a stop button that only flickers is nothing', () => {
    const { brain, acts } = play()
    for (let at = 0; at < 9000; at += 400) brain.look(at % 800 === 0, false, at)
    assert.deepEqual(acts, [])
  })
})

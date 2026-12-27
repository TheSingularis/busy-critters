import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { actFor, Brain } from '../../dist-dev/testing.mjs'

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

describe('tools', () => {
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
  test('a stop button that only flickers is nothing', () => {
    const { brain, acts } = play()
    for (let at = 0; at < 9000; at += 400) brain.look(at % 800 === 0, false, at)
    assert.deepEqual(acts, [])
  })
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { actFor, Brain } from '../dist-dev/testing.mjs'

const play = () => {
  const acts = []
  const brain = new Brain(doing => acts.at(-1) !== doing.act && acts.push(doing.act), () => 0.5)
  return { brain, acts, hear: (...all) => all.forEach(news => brain.hear({ id: 1, ...news })) }
}

test('a whole answer', () => {
  const { brain, acts, hear } = play()
  hear({ k: 'start' }, { k: 'thinking' }, { k: 'tool', tool: 'a', name: 'web_search' }, { k: 'result', tool: 'a', isBad: false }, { k: 'text' }, { k: 'end', how: 'done' })
  assert.deepEqual(acts, ['ponder', 'web', 'think', 'reply', 'done'])
  assert.equal(brain.now().computer, 2)
})
test('claude.ai tools', () => {
  const kinds = { artifacts: 'code', create_file: 'code', str_replace: 'code', bash_tool: 'command', view: 'read', web_fetch: 'web', conversation_search: 'read', Agent: 'team' }
  for (const [tool, act] of Object.entries(kinds)) assert.equal(actFor(tool), act, tool)
})
test('agents get a helper each, and one that fails is cut', () => {
  const { brain, hear } = play()
  hear({ k: 'start' }, { k: 'tool', tool: 'a', name: 'Agent' }, { k: 'tool', tool: 'b', name: 'Agent' })
  assert.deepEqual(brain.now().helpers, [0, 1])
  hear({ k: 'result', tool: 'a', isBad: true })
  assert.deepEqual([brain.now().helpers, brain.now().cut, brain.now().act], [[1], [{ id: 0, how: 'failed' }], 'team'])
})
test('how it can end', () => {
  for (const [how, act] of [['cut', 'pause'], ['limit', 'spent'], ['offline', 'lost'], ['error', 'lost']]) {
    const { acts, hear } = play()
    hear({ k: 'start' }, { k: 'text' }, { k: 'end', how })
    assert.equal(acts.at(-1), act)
  }
})
test('stopped on the page while the stream runs on', () => {
  const { brain, acts, hear } = play()
  hear({ k: 'start' }, { k: 'text' })
  assert.deepEqual([brain.look(true, true, 0), brain.look(false, false, 500), brain.look(false, false, 2000)], [[], [], [1]])
  hear({ k: 'thinking' })
  assert.equal(acts.at(-1), 'pause')
})
test('without a stop button he goes by the stream alone', () => {
  const { brain, acts, hear } = play()
  hear({ k: 'start' }, { k: 'text' })
  assert.deepEqual(brain.look(false, false, 9000), [])
  assert.equal(acts.at(-1), 'reply')
})
test('without a stream he goes by the page', () => {
  const { brain, acts } = play()
  for (const [isBusy, isWriting, at] of [[true, false, 0], [true, false, 1300], [true, true, 1700], [false, false, 3000], [false, false, 4300]]) brain.look(isBusy, isWriting, at)
  assert.deepEqual(acts, ['ponder', 'reply', 'done'])
})

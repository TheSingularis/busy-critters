/** Letters get their time, whatever Claude does next. The seconds are like those of a real project chat. */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { begin, Brain, deliver, hear, move, tick } from '../../dist-dev/testing.mjs'

const PER_TICK = 3
const start = { k: 'start', isLong: true }
const tool = (id, name) => ({ k: 'tool', tool: id, name })
const over = id => ({ k: 'result', tool: id, isBad: false })
const done = { k: 'end', how: 'done' }
const sends = [[0, start], [2, tool('a', 'mcp__hearthbot__message_thread')], [3, over('a')]]
const wakes = [[0, { k: 'letter' }], [0.5, start]]
/** Plays 20 seconds. Says how long the letter was open to be read, in seconds, and when he began to celebrate. */
const play = news => {
  let live
  const brain = new Brain(doing => live !== undefined && hear(live, doing), () => 0)
  live = begin(brain.now())
  const left = [...news]
  const seen = { read: 0, isPutAway: false, celebrates: undefined, ends: undefined }
  for (let i = 0; i < 20 * 10 * PER_TICK; i++) {
    const now = i / (10 * PER_TICK)
    while (left.length > 0 && left[0][0] <= now) brain.hear({ id: 1, ...left.shift()[1] })
    if (i % PER_TICK === 0) tick(live, false)
    deliver(live, 2, false)
    move(live, 2, false)
    if (live.show !== undefined) {
      seen.read = Math.max(seen.read, (live.show.read ?? 0) / 10)
      seen.isPutAway ||= live.show.away !== undefined
      seen.ends = now
    }
    if (live.scene === 'done') seen.celebrates ??= now
  }
  return seen
}

describe('a letter is seen whole', () => {
  const all = {
    'as another tool starts right after': [...sends, [3.3, tool('b', 'Bash')]],
    'among many quick tools': [...sends, ...Array.from({ length: 20 }, (_, i) => [3.3 + i * 0.6, tool(`b${i}`, i % 2 === 0 ? 'Read' : 'Bash')])],
    'as Claude is done at once': [...sends, [3.2, done]],
    'as Claude is done a moment later': [...sends, [4, done]],
    'when it wakes Claude, who works at once': [...wakes, [1, tool('b', 'Bash')], [2, over('b')], [2.5, tool('c', 'Read')]],
    'when it wakes Claude, who only answers': [...wakes, [1.5, { k: 'text' }], [2.5, done]],
    'when it comes in the middle of work': [[0, start], [1, tool('b', 'Bash')], [4, { k: 'letter' }], [4.5, over('b')], [5, tool('c', 'Read')], [6, { k: 'text' }]],
  }
  for (const [when, news] of Object.entries(all)) test(when, () => {
    const { read, isPutAway, celebrates, ends } = play(news)
    assert.ok(read >= 0.99, `open for ${read} s`)
    assert.equal(isPutAway, false)
    if (news.at(-1)[1] === done) assert.ok(celebrates >= ends && celebrates < 9, `celebrates at ${celebrates}`)
  })
  test('but not when Claude is stopped', () => assert.equal(play([...sends, [3.2, { k: 'end', how: 'cut' }]]).read, 0))
})

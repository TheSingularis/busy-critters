/** Plays long, random sessions through the whole engine as the extension runs it, for every character. */
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { become, begin, betweenOf, Brain, CHARACTERS, deliver, dropOf, frame, greet, HEIGHT, hear, IDLES, idleOf, inkOf, move, pickAnother, press, step, tick, timeOf, typing } from '../../dist-dev/testing.mjs'

/** Always the same numbers for a seed, so that a failure can be played again. */
const dice = seed => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
const session = (seed, room = 2) => {
  const random = dice(seed)
  const brain = new Brain(doing => live && hear(live, doing), random)
  let live = begin(brain.now(), undefined, seed % 9)
  const draw = () => {
    greet(live, false)
    return frame(live.scene, timeOf(live), live.computer, live.shown, { helpers: typing(live), room }, dropOf(live), idleOf(live), live.lids.shut > 0, betweenOf(live))
  }
  let frames = 0
  const run = count => {
    for (let i = 0; i < count; i++) {
      if (++frames % 3 === 0) {
        tick(live, true)
        pickAnother(live)
      }
      deliver(live, room, false)
      move(live, room, false)
      step(live, false)
      for (const [x, y, w, h, color] of draw()) assert.ok([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0 && y >= 0 && y + h <= HEIGHT && /^#/.test(inkOf(color)), `seed ${seed}, frame ${frames}`)
    }
  }
  const click = (x, y) => press(live, room, { type: 'down', button: 'left', x: 0, y: 0, fine: { x: x / (16 / 3), y: y / 12 } }, draw)
  return { brain, run, click, random, live: () => live }
}

for (const [i, { id, name }] of CHARACTERS.entries()) test(`${name} lives through a random session`, t => {
  t.mock.method(Math, 'random', dice(i + 100))
  become(id)
  const { brain, run, click, random } = session(i + 1)
  let stream = 0
  let isOpen = false
  const tools = ['mcp__hearthbot__message_thread', 'SendMessage', 'AskUserQuestion', 'web_search', 'bash_tool', 'create_file', 'view', 'Agent', 'image_search']
  for (let n = 0; n < 60; n++) {
    const p = random()
    if (!isOpen) {
      brain.hear({ k: 'start', id: ++stream })
      isOpen = true
    } else if (p < 0.2) brain.hear({ k: 'thinking', id: stream })
    else if (p < 0.4) brain.hear({ k: 'text', id: stream })
    else if (p < 0.7) brain.hear({ k: 'tool', id: stream, tool: `${n % 4}`, name: tools[Math.floor(random() * tools.length)], named: 'agent', to: random() < 0.5 ? 'agent' : 'thread' })
    else if (p < 0.88) brain.hear({ k: 'result', id: stream, tool: `${n % 4}`, isBad: random() < 0.3 })
    else {
      brain.hear({ k: 'end', id: stream, how: ['done', 'cut', 'error', 'limit', 'offline'][Math.floor(random() * 5)] })
      isOpen = false
    }
    const q = random()
    if (q < 0.08) brain.hear({ k: 'letter', id: stream })
    else if (q < 0.14) brain.hear({ k: 'compact', id: stream })
    else if (q < 0.2) brain.hear({ k: 'compacted', id: stream, isGood: random() < 0.5 })
    else if (q < 0.26) brain.hear({ k: ['wait', 'stuck', 'limit'][n % 3], id: stream })
    else if (q < 0.34) brain.hear({ k: 'left', id: stream, task: `task ${n % 3}`, what: n % 2 ? 'shell' : 'agent' })
    else if (q < 0.42) brain.hear({ k: 'ended', id: stream, task: `task ${n % 3}`, how: ['completed', 'failed', 'stopped'][n % 3] })
    if (random() < 0.3) click(random() * 172, random() * 48)
    run(Math.floor(random() * 120))
  }
})

describe('letters', () => {
  for (const [way, news] of Object.entries({
    out: [{ k: 'tool', tool: 'a', name: 'mcp__hearthbot__message_thread' }, { k: 'result', tool: 'a', isBad: false }],
    in: [{ k: 'letter' }],
  })) test(`one that goes ${way} is played, and put away`, () => {
    become('calico')
    const { brain, run, live } = session(3)
    run(120)
    for (const one of [{ k: 'start', isLong: true }, { k: 'tool', tool: 'r', name: 'Read' }]) brain.hear({ id: 1, ...one })
    run(90)
    brain.hear({ id: 1, k: 'result', tool: 'r', isBad: false })
    news.forEach(one => brain.hear({ id: 1, ...one }))
    run(45)
    assert.deepEqual([live().show?.isGetting, live().show?.to], [way === 'in', undefined])
    brain.hear({ id: 1, k: 'text' })
    run(400)
    assert.deepEqual([live().show, live().scene], [undefined, 'reply'])
  })
  test('one to a helper reaches it', () => {
    become('calico')
    const { brain, run, live } = session(3)
    run(120)
    for (const one of [{ k: 'start', isLong: true }, { k: 'tool', tool: 'a', name: 'Agent', named: 'mini' }, { k: 'left', task: 'x', what: 'agent', tool: 'a' }, { k: 'result', tool: 'a', isBad: false }]) brain.hear({ id: 1, ...one })
    run(120)
    for (const one of [{ k: 'tool', tool: 'm', name: 'SendMessage', to: 'mini' }, { k: 'result', tool: 'm', isBad: false }]) brain.hear({ id: 1, ...one })
    let wasRead = false
    for (let i = 0; i < 150; i++) {
      run(1)
      wasRead ||= live().helpers[0]?.reads !== undefined
    }
    assert.ok(wasRead)
  })
})
describe('timing', () => {
  test('he reaches each scene, and stands about again after it', () => {
    become('tabby')
    const { brain, run, live } = session(3)
    run(120)
    brain.hear({ k: 'start', id: 1 })
    run(60)
    assert.equal(live().scene, 'ponder')
    brain.hear({ k: 'tool', id: 1, tool: 'a', name: 'web_search' })
    run(90)
    assert.equal(live().scene, 'web')
    brain.hear({ k: 'end', id: 1, how: 'done' })
    run(130)
    assert.equal(live().scene, 'done')
    run(150)
    assert.equal(live().scene, 'idle')
  })
  test('after five quiet minutes he sleeps, and a click wakes him', t => {
    t.mock.method(Math, 'random', dice(5))
    const { run, click, live } = session(1)
    run(30 * 60 * 6)
    assert.equal(live().scene, 'sleep')
    click(2 * 38 + 12 + 24, 42)
    run(30)
    assert.equal(live().scene, 'idle')
  })
})

test('only those who rest on their feet balance on one side or sit down', () => {
  for (const { id, isBird } of CHARACTERS) {
    become(id)
    const live = session(1).live()
    IDLES.forEach(({ name }, which) => {
      live.idle = { which, t: 0 }
      pickAnother(live)
      const isSkipped = !isBird && (name === 'Balances on one side' || name === 'Sits down for a bit')
      assert.equal(live.idle === undefined, isSkipped, `${id}: ${name}`)
      assert.ok(!isSkipped || live.untilIdle === 0)
    })
  }
})

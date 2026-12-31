/** The built extension in a real Chromium. Set CHROMIUM to use a browser of your own. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, before, describe, test } from 'node:test'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { ROOT, VERSION } from '../../scripts/lib.mjs'
import { CHARACTERS, OUTFITS, PIECES } from '../../dist-dev/testing.mjs'
import { read } from '../png.mjs'
import { ACTS, serve, THREAD_ACTS, until, wait, WHOLE } from './server.mjs'

const extension = join(ROOT, 'dist/chromium')
/** Chromium gives an unpacked extension an id made from where it is. */
const id = [...createHash('sha256').update(extension).digest('hex').slice(0, 32)].map(digit => String.fromCharCode(97 + parseInt(digit, 16))).join('')
let server, browser, page
const errors = []
before(async () => {
  server = await serve()
  browser = await chromium.launchPersistentContext('', {
    ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chromium' }),
    headless: true,
    ignoreHTTPSErrors: true,
    viewport: { width: 900, height: 500 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--host-resolver-rules=MAP claude.ai 127.0.0.1', '--no-proxy-server'],
  })
  page = await browser.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(server.url)
})
after(async () => {
  await browser?.close()
  server?.close()
})
const act = () => page.evaluate(() => document.querySelector('busy-critters')?.dataset.act)
const place = () => page.evaluate(() => {
  const host = document.querySelector('busy-critters')
  if (host === null || getComputedStyle(host).display === 'none') return null
  const { left, top, right, bottom } = host.getBoundingClientRect()
  return { left, top, right, bottom, box: document.querySelector('#box').getBoundingClientRect().toJSON() }
})
/** The colours in his picture, and only there. */
const colors = async () => {
  const { left, top, right, bottom } = await place()
  return read(await page.screenshot({ clip: { x: left, y: top, width: right - left, height: bottom - top } })).colors()
}
const settings = async work => {
  const popup = await browser.newPage()
  popup.on('pageerror', error => errors.push(error.message))
  await popup.goto(`chrome-extension://${id}/popup.html`)
  try {
    return await work(popup)
  } finally {
    await popup.close()
  }
}
const isThere = body => async () => (await colors()).has(body)

describe('in Chromium', { timeout: 120_000 }, () => {
  test('he turns up on the message box, near its right end', async () => {
    const at = await until(place, found => found !== null)
    assert.ok(Math.abs(at.bottom - at.box.top) < 1)
    assert.ok(Math.abs(at.box.right - 12 - at.right) < 1)
    assert.equal(await until(isThere(CHARACTERS[0].body), Boolean), true)
  })
  test('he goes with the box as it grows', async () => {
    await page.evaluate(() => { document.querySelector('[data-testid="chat-input"]').style.minHeight = '120px' })
    const at = await until(place, found => Math.abs(found.bottom - found.box.top) < 1)
    assert.ok(Math.abs(at.bottom - at.box.top) < 1)
  })
  test('he acts out an answer, and the page gets all of it', async () => {
    await page.evaluate(() => { said.length = 0; void send('whole') })
    const acts = []
    await until(act, now => { if (acts.at(-1) !== now) acts.push(now); return now === 'done' })
    assert.deepEqual(acts.filter(one => one !== 'idle' && one !== 'think'), ACTS)
    assert.equal(await until(() => page.evaluate(() => window.got), Boolean), WHOLE)
  })
  test('no words of it are passed on', async () => {
    const said = await page.evaluate(() => window.said.join())
    assert.match(said, /web_search/)
    assert.doesNotMatch(said, /PRIVATE/)
  })
  test('when the page stops reading he pauses, and the request closes', async () => {
    const { closed } = server.state
    await page.evaluate(() => { void send('hang') })
    assert.equal(await until(act, now => now === 'web'), 'web')
    await wait(800)
    await page.evaluate(() => { void reader.cancel() })
    assert.equal(await until(act, now => now === 'pause'), 'pause')
    assert.equal(await until(() => server.state.closed, now => now > closed), closed + 1)
  })
  test('when the page aborts the request he pauses, and it closes', async () => {
    const { closed } = server.state
    await page.evaluate(() => { void send('hang') })
    assert.equal(await until(act, now => now === 'web'), 'web')
    await page.evaluate(() => stopper.abort())
    assert.equal(await until(act, now => now === 'pause'), 'pause')
    assert.equal(await until(() => server.state.closed, now => now > closed), closed + 1)
  })
  test('out of usage', async () => {
    await page.evaluate(() => { void send('limit') })
    assert.equal(await until(act, now => now === 'spent'), 'spent')
  })
  for (const how of ['stream', 'socket', 'events', 'project']) test(`he acts out a thread that comes by ${how}, and its letters`, async () => {
    await page.evaluate(how => { said.length = acts.length = 0; void follow(how) }, how)
    const acts = await until(() => page.evaluate(() => window.acts), now => now.includes('done'))
    assert.deepEqual(acts.filter(one => one !== 'think'), THREAD_ACTS)
    const said = await page.evaluate(() => window.said.join())
    assert.match(said, how === 'project' ? /"k":"left".*"task":"cmsg_abc"/ : /"k":"letter"/)
    assert.doesNotMatch(said, /PRIVATE/)
  })
  test('he goes by the page when nothing else tells: a square on a button, and words that grow', async () => {
    await page.evaluate(() => { acts.length = 0; write() })
    const acts = await until(() => page.evaluate(() => window.acts), now => now.includes('done'), 12_000)
    assert.deepEqual(acts, ['ponder', 'reply', 'done'])
  })
  test('he goes by what the page says, when nothing else tells', async () => {
    const other = await browser.newPage()
    await other.goto(server.url)
    const act = is => until(() => other.evaluate(() => document.querySelector('busy-critters')?.dataset.act), now => now === is)
    assert.equal(await act('idle'), 'idle')
    await other.evaluate(() => { status('Thinking'); document.querySelector('#go').dataset.testid = 'chat-input-stop' })
    assert.equal(await act('ponder'), 'ponder')
    // The sign that words come stays on, as it does on the real page.
    await other.evaluate(() => { const sign = document.createElement('i'); sign.dataset.isStreaming = 'true'; document.body.append(sign); status('Ran a command') })
    assert.equal(await act('reply'), 'reply')
    for (const [said, is, agents, listed] of [['Running a command', 'command'], ['Searching the web', 'web'], ['Running an agent', 'team'], ['Running an agent', 'team', undefined, 2], ['Running 3 agents', 'team'], ['Running an agent', 'team', 4]]) {
      await other.evaluate(all => status(...all), [said, agents, listed])
      assert.equal(await act(is), is)
      const helpers = is === 'team' ? agents ?? listed ?? Number(/\d/.exec(said) ?? 1) : 0
      assert.equal(await until(() => other.evaluate(() => Number(document.querySelector('busy-critters').dataset.helpers)), now => now === helpers), helpers)
    }
    await other.evaluate(() => { document.querySelector('#go').dataset.testid = 'chat-input-send' })
    assert.equal(await act('done'), 'done')
    await other.close()
  })
  test('he goes on while someone types, though the stop button is hidden and the typed words grow', async () => {
    const type = async () => {
      await until(() => page.evaluate(() => window.acts), now => now.includes('reply'))
      await page.evaluate(() => { document.querySelector('[aria-label="Zastavit"]').remove(); document.querySelector('[data-testid="chat-input"]').textContent = 'x' })
      await page.locator('[data-testid="chat-input"]').pressSequentially('a message that takes a while to type', { delay: 60 })
      return page.evaluate(() => [...window.acts])
    }
    await page.evaluate(() => { acts.length = 0; document.querySelector('[data-testid="chat-input"]').textContent = ''; write() })
    assert.ok(!(await type()).includes('done'))
    await page.evaluate(() => { document.querySelector('[data-testid="chat-input"]').textContent = '' })
    assert.equal((await until(() => page.evaluate(() => window.acts), now => now.at(-1) === 'done')).at(-1), 'done')
    await page.evaluate(() => { document.querySelector('[data-testid="chat-input"]').textContent = 'Test' })
  })
  test('the report has kinds and numbers, and nothing else', async () => {
    const report = await page.evaluate(() => busyCritters())
    assert.match(report, /socket claude\.ai\/v1\/sessions\/ws\/:id\/subscribe/)
    assert.match(report, /chat \[\{id:text,name:'Read'/)
    assert.match(report, /s tool Read/)
    assert.doesNotMatch(report, /PRIVATE|abc/)
  })
  test('only he can be clicked, not the page around him', async () => {
    const reach = () => page.evaluate(() => document.querySelector('busy-critters').style.pointerEvents)
    const { right, bottom } = await place()
    const each = await page.evaluate(() => Math.max(1, Math.round(1.5 * devicePixelRatio)) / devicePixelRatio)
    await until(async () => { await page.mouse.move(right - (96 - 36) * each, bottom - 10 * each); return reach() }, now => now === 'auto')
    assert.equal(await reach(), 'auto')
    await page.mouse.click(right - (96 - 36) * each, bottom - 10 * each)
    await page.mouse.move(right - 2, bottom - 90)
    assert.equal(await reach(), 'none')
  })
  test('the settings show everyone', async () => {
    await settings(async popup => {
      assert.deepEqual(await popup.locator('#characters label').allInnerTexts(), CHARACTERS.map(({ name }) => name))
      assert.equal(await popup.locator('input[value="tabby"]').isChecked(), true)
      const pictures = await popup.evaluate(() => [...document.querySelectorAll('#characters canvas')].map(canvas => canvas.toDataURL()))
      assert.equal(new Set(pictures).size, CHARACTERS.length)
    })
  })
  test('the settings say which version it is, and link to the source and to Ko-fi', async () => {
    await settings(async popup => {
      assert.equal(await popup.locator('#version').innerText(), `v${VERSION}`)
      for (const [name, address] of [['GitHub', 'https://github.com/TheSingularis/busy-critters'], ['Ko-fi', 'https://ko-fi.com/thesingularis']]) {
        const link = popup.getByRole('link', { name })
        assert.deepEqual([await link.getAttribute('href'), await link.getAttribute('target')], [address, '_blank'])
      }
    })
  })
  for (const { id: who, name, body } of [...CHARACTERS].reverse()) test(`he becomes the ${name.toLowerCase()} at once, and it is kept`, async () => {
    await settings(popup => popup.locator(`label:has(input[value="${who}"])`).click())
    assert.equal(await until(isThere(body), Boolean), true)
    await settings(async popup => assert.equal(await until(() => popup.locator(`input[value="${who}"]`).isChecked(), Boolean), true))
  })
  test('the settings offer to allow the site only while the browser keeps it back, and then ask for a reload', async () => {
    const shown = popup => popup.locator('.notice:visible').evaluateAll(all => all.map(one => one.id).join())
    const extensions = await browser.newPage()
    await extensions.goto('chrome://extensions')
    const access = hostAccess => extensions.evaluate(([extensionId, hostAccess]) => chrome.developerPrivate.updateExtensionConfiguration({ extensionId, hostAccess }), [id, hostAccess])
    await settings(async popup => {
      await wait(500)
      assert.equal(await shown(popup), '')
      await access('ON_CLICK')
      assert.equal(await until(() => shown(popup), now => now === 'access'), 'access')
      await access('ON_ALL_SITES')
      assert.equal(await until(() => shown(popup), now => now !== 'access'), '')
    })
    // A tab that was loaded without the access has nobody in it until it is loaded again.
    await access('ON_CLICK')
    await page.reload()
    await wait(1000)
    assert.equal(await page.locator('busy-critters').count(), 0)
    await access('ON_ALL_SITES')
    await settings(async popup => assert.equal(await until(() => shown(popup), now => now === 'reload'), 'reload'))
    await page.reload()
    await until(place, found => found !== null)
    await settings(async popup => {
      await wait(500)
      assert.equal(await shown(popup), '')
    })
    await extensions.close()
  })
  const kept = () => settings(popup => popup.evaluate(async () => (await chrome.storage.local.get('outfit')).outfit))
  const menus = () => page.locator('busy-critters[data-menu]').count()
  /** Where he is, for the mouse: the middle of his head. */
  const onHim = async () => {
    const { right, bottom } = await place()
    const each = await page.evaluate(() => Math.max(1, Math.round(1.5 * devicePixelRatio)) / devicePixelRatio)
    return [right - (96 - 28) * each, bottom - 12 * each]
  }
  /** The menu is out of the page's reach, and the tests' too, so its buttons are clicked by where they are. */
  const openMenu = async () => {
    // He may be down behind the box to change, and then there is nothing of him to click.
    const isOpen = await until(async () => {
      const [x, y] = await onHim()
      await page.mouse.move(x + Math.random(), y)
      if (await page.evaluate(() => document.querySelector('busy-critters').style.pointerEvents) !== 'auto') return false
      await page.mouse.click(x, y, { button: 'right' })
      return await menus() === 1
    }, Boolean)
    assert.equal(isOpen, true)
    return page.locator('busy-critters[data-menu]').boundingBox()
  }
  test('the settings dress him: a whole outfit, then with another hat, and off with it', async () => {
    await settings(async popup => {
      const pick = name => popup.locator('#pieces label').filter({ has: popup.getByText(name, { exact: true }) }).click()
      const isOn = name => popup.getByRole('radio', { name, exact: true }).isChecked()
      await popup.getByText('Outfit', { exact: true }).click()
      assert.deepEqual(await popup.locator('#pieces label').allInnerTexts(), OUTFITS.map(({ name }) => name))
      assert.equal(await popup.locator('#remove').isDisabled(), true)
      await pick('Superhero')
      assert.equal(await isOn('Superhero'), true)
      await popup.getByText('Hats', { exact: true }).click()
      assert.deepEqual(await popup.locator('#pieces label').allInnerTexts(), ['None', ...PIECES.hat.map(({ name }) => name)])
      assert.equal(await isOn('None'), true)
      await pick('Top hat')
      await popup.getByText('Extras', { exact: true }).click()
      assert.equal(await isOn('Hero mask'), true)
      await pick('None')
    })
    assert.deepEqual(await kept(), { hat: 'top', clothes: 'hero' })
    // His cape.
    assert.equal(await until(isThere('#c8323c'), Boolean), true)
    await page.reload()
    await until(place, found => found !== null)
    assert.equal(await until(isThere('#c8323c'), Boolean), true)
    await settings(async popup => {
      await popup.getByText('Outfit', { exact: true }).click()
      await popup.locator('#remove').click()
      assert.equal(await popup.locator('#remove').isDisabled(), true)
    })
    assert.deepEqual(await kept(), {})
    assert.equal(await until(isThere('#c8323c'), now => !now), false)
  })
  test('a right click on him opens the outfits, and one beside him does not', async () => {
    await page.mouse.click(300, 60, { button: 'right' })
    assert.equal(await menus(), 0)
    await page.locator('[data-testid="chat-input"]').focus()
    const { x, y, width, height } = await openMenu()
    assert.ok(x >= 0 && y >= 0 && x + width <= 900 && y + height <= 500, JSON.stringify({ x, y, width, height }))
    // The first of them, the chef.
    await page.mouse.click(x + 40, y + 40)
    assert.equal(await until(menus, now => now === 0), 0)
    assert.deepEqual(await kept(), OUTFITS[0].look)
    assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), 'chat-input')
  })
  test('the menu can surprise, and takes everything off', async () => {
    const at = async across => {
      const { x, y, width, height } = await openMenu()
      await page.mouse.click(x + width * across, y + height - 45)
      assert.equal(await until(menus, now => now === 0), 0)
      return kept()
    }
    const look = await at(0.25)
    assert.ok(look.hat && look.clothes, JSON.stringify(look))
    assert.deepEqual(await at(0.75), {})
  })
  test('the menu goes on Escape, which the page does not hear, and on a click beside it', async () => {
    await page.evaluate(() => { window.keys = []; document.addEventListener('keydown', ({ key }) => keys.push(key)) })
    await openMenu()
    await page.keyboard.press('Escape')
    assert.equal(await menus(), 0)
    await page.keyboard.press('Escape')
    assert.deepEqual(await page.evaluate(() => keys), ['Escape'])
    await openMenu()
    await page.mouse.click(10, 10)
    assert.equal(await menus(), 0)
    assert.deepEqual(await kept(), {})
  })
  test('the size', async () => {
    const tall = async () => { const { top, bottom } = await place(); return bottom - top }
    await settings(popup => popup.locator('#size').selectOption('small'))
    const small = await until(tall, now => now === 48)
    await settings(popup => popup.locator('#size').selectOption('large'))
    assert.deepEqual([small, await until(tall, now => now === 96)], [48, 96])
  })
  test('switched off he is gone, and switched on he is back', async () => {
    await settings(popup => popup.locator('#on').click())
    assert.equal(await until(place, found => found === null), null)
    await settings(popup => popup.locator('#on').click())
    assert.notEqual(await until(place, found => found !== null), null)
  })
  test('with a thread open beside the chat there is one on each, and each keeps to its own', async () => {
    const other = await browser.newPage()
    await other.goto(server.url)
    await other.evaluate(() => beside())
    const hosts = () => other.evaluate(() => [...document.querySelectorAll('busy-critters')].filter(one => one.style.display === 'block').map(one => ({ act: one.dataset.act, right: one.getBoundingClientRect().right })))
    const [chat, thread] = await until(hosts, now => now.length === 2)
    assert.ok(chat.right < 460 && thread.right > 480)
    await other.evaluate(() => { void follow('project') })
    const acts = [[], []]
    await until(hosts, now => { now.forEach(({ act }, i) => { if (acts[i].at(-1) !== act) acts[i].push(act) }); return now[0].act === 'done' })
    assert.deepEqual(acts[0].filter(one => one !== 'think' && one !== 'idle'), THREAD_ACTS)
    assert.deepEqual(acts[1].filter(one => one !== 'think' && one !== 'idle' && one !== 'ponder' && one !== 'done'), ['web'])
    await other.close()
  })
  test('a page that is opened while a thread only thinks has its helper, which stays', async () => {
    const other = await browser.newPage()
    await other.goto(`${server.url}?early`)
    const act = () => other.evaluate(() => document.querySelector('busy-critters')?.dataset.act)
    assert.equal(await until(act, now => now === 'team'), 'team')
    await wait(3000)
    assert.equal(await act(), 'team')
    await other.close()
  })
  test('in a tab that does not hear of a working thread, the list on the page is enough for a helper', async () => {
    const other = await browser.newPage()
    await other.goto(server.url)
    const helpers = is => until(() => other.evaluate(() => Number(document.querySelector('busy-critters')?.dataset.helpers ?? 0)), now => now === is, 8000)
    await other.evaluate(() => {
      history.replaceState(null, '', '/code/project/chan_quiet1')
      document.body.insertAdjacentHTML('beforeend', '<article>Working · 7</article><section id="overview"><button><span>Working</span><span> · </span><span id="many">2</span></button></section>')
    })
    assert.equal(await helpers(2), 2)
    await other.evaluate(() => { document.querySelector('#many').textContent = '1' })
    assert.equal(await helpers(1), 1)
    await other.evaluate(() => document.querySelector('#overview').remove())
    assert.equal(await helpers(0), 0)
    await other.close()
  })
  test('a page without a message box stays as it is', async () => {
    const other = await browser.newPage()
    await other.goto(server.url.replace('new', 'bare'))
    await wait(1200)
    assert.equal(await other.locator('busy-critters').count(), 0)
    await other.close()
  })
  test('when the extension is switched off he goes, and the page still works', async () => {
    const extensions = await browser.newPage()
    await extensions.goto('chrome://extensions')
    await extensions.evaluate(one => chrome.management.setEnabled(one, false), id)
    await extensions.close()
    assert.equal(await until(() => page.locator('busy-critters').count(), now => now === 0), 0)
    await wait(700)
    await page.evaluate(() => { said.length = 0; window.got = undefined; void send('whole') })
    assert.equal(await until(() => page.evaluate(() => window.got), Boolean), WHOLE)
    assert.deepEqual(await page.evaluate(() => window.said), [])
  })
  test('nothing went wrong on the way', () => assert.deepEqual(errors, []))
})

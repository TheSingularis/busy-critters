/**
 * The built extension on a phone. By itself this is the desktop Firefox made as small and as sharp as a phone, with a finger
 * for a mouse: quick, and the same engine. With ANDROID set to the name of the app, such as `org.mozilla.firefox`, the same
 * tests run in the real Firefox for Android on the device that `adb` finds, with its own keyboard, bars and rotation.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, before, describe, test } from 'node:test'
import { Command, Name } from 'selenium-webdriver/lib/command.js'
import { CHARACTERS } from '../../dist-dev/testing.mjs'
import { read } from '../png.mjs'
import { adb, open, POPUP } from './gecko.mjs'
import { ACTS, until, wait, WHOLE } from './server.mjs'

const android = process.env.ANDROID
/** Of a common phone: its width and height in CSS pixels, and how many real ones go into each. */
const [WIDTH, HEIGHT, DENSITY] = [412, 780, 2.625]
let browser, driver
const go = async (query = '') => {
  await driver.get(`${browser.server.url.replace('new', 'phone')}${query}`)
  // The first page after a start takes an emulator a while.
  if (await until(place, Boolean, android ? 60_000 : 8000)) return
  const page = await run(`return {
    url: location.href, state: document.readyState, size: [innerWidth, innerHeight], isTapped: typeof busyCritters === 'function',
    box: document.querySelector('#box')?.getBoundingClientRect(), him: document.querySelector('busy-critters')?.outerHTML }`)
  assert.fail(`He is not there. ${JSON.stringify({ page, extension: await browser.state() }, null, 2)}`)
}
before(async () => {
  browser = await open({
    android,
    prefs: {
      // He then only moves when he has a reason to, so a picture of him tells whether a tap reached him.
      'ui.prefersReducedMotion': 1,
      // An emulator says that it has a mouse. A phone has a finger, and nothing better.
      'ui.primaryPointerCapabilities': 1,
      'ui.allPointerCapabilities': 1,
      ...(!android && { 'layout.css.devPixelsPerPx': String(DENSITY), 'dom.disable_open_during_load': false, 'dom.w3c_touch_events.enabled': 1 }),
    },
  })
  ;({ driver } = browser)
  if (!android) {
    // A window with toolbars can't be as narrow as a phone. One without can.
    const before = await driver.getAllWindowHandles()
    await run("open('about:blank', '', 'popup,width=412,height=780')")
    const [popup] = (await until(() => driver.getAllWindowHandles(), now => now.length > before.length)).filter(one => !before.includes(one))
    await driver.switchTo().window(popup)
    await resize(WIDTH, HEIGHT)
  }
  await go()
  if (!android) return
  // The home screen may come by itself, and then only now and then. So it always does, and Firefox has to get past it.
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
  await until(isFront, now => !now, 5000)
  await toFront('after the start')
})
after(() => browser?.close())

/**
 * The windows that get the taps and the keyboard, one for each display. The emulator can have a second display with a home screen
 * of its own, and list that first. On the first, its home screen can also come up over Firefox, and WebDriver doesn't notice.
 */
const front = () => (adb('shell', 'dumpsys', 'window').match(/mCurrentFocus.*/g) ?? []).join(' ')
const isFront = () => front().includes(`${android}/`)
const toFront = async when => {
  if (await until(isFront, Boolean, 2000)) return
  console.log(`Firefox was not in front ${when}: ${front()}`)
  // As a tap on its icon would. `am start` finds no app by its name alone, only by the name of its activity too.
  adb('shell', 'monkey', '-p', android, '-c', 'android.intent.category.LAUNCHER', '1')
  assert.ok(await until(isFront, Boolean, 10_000), `Firefox comes to the front. There now: ${front()}`)
}

const run = (code, ...args) => driver.executeScript(code, ...args)
/** The window has edges of its own, so it is asked for until the page inside is right. */
const resize = async (width, height) => {
  const [outer, inner] = [await driver.manage().window().getRect(), await run('return [innerWidth, innerHeight]')]
  await driver.manage().window().setRect({ width: Math.round(outer.width + width - inner[0]), height: Math.round(outer.height + height - inner[1]) })
  await until(() => run('return innerWidth'), now => Math.abs(now - width) <= 1)
}
const place = () => run(`
  const host = document.querySelector('busy-critters')
  if (host === null || getComputedStyle(host).display === 'none') return null
  const { left, top, right, bottom } = host.getBoundingClientRect()
  return { left, top, right, bottom, box: document.querySelector('#box').getBoundingClientRect().toJSON(), wide: document.documentElement.clientWidth, sharp: devicePixelRatio }`)
const isOn = at => at !== null && Math.abs(at.bottom - at.box.top) < 1 && Math.abs(at.box.right - 12 - at.right) < 1
const isWhole = at => isOn(at) && at.left >= 0 && at.top >= 0 && at.right <= at.wide
const touch = actions => driver.execute(new Command(Name.ACTIONS).setParameter('actions', [{ type: 'pointer', id: 'finger', parameters: { pointerType: 'touch' }, actions }]))
const tap = (x, y) => touch([{ type: 'pointerMove', duration: 0, x: Math.round(x), y: Math.round(y) }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 60 }, { type: 'pointerUp', button: 0 }])
/** The middle of his body, and a spot in his picture where nothing is drawn. */
const him = async () => { const { right, bottom } = await place(); const each = await size(); return [right - (96 - 36) * each, bottom - 10 * each] }
const beside = async () => { const { right, bottom } = await place(); return [right - 3, bottom - 60] }
const size = () => run('return Math.max(1, Math.round(1.5 * devicePixelRatio)) / devicePixelRatio')
const photo = async () => {
  const { left, top, right, bottom } = await place()
  const all = read(Buffer.from(await driver.takeScreenshot(), 'base64'))
  const each = all.width / await run('return innerWidth')
  const dots = []
  for (let y = Math.ceil(top * each); y < bottom * each - 1; y++) for (let x = Math.ceil(left * each); x < right * each - 1; x++) dots.push(all.at(x, y))
  return dots
}
/** The same for the same picture of him. */
const look = async () => createHash('sha256').update((await photo()).join()).digest('hex')
const colors = async () => new Set(await photo())
const act = () => run("return document.querySelector('busy-critters')?.dataset.act")

describe(android ? `in Firefox for Android (${android})` : 'at the size of a phone', { timeout: 600_000 }, () => {
  test('it is a phone', async () => {
    const { userAgent, coarse, wide } = await run("return { userAgent: navigator.userAgent, coarse: matchMedia('(pointer: coarse)').matches, wide: innerWidth }")
    assert.ok(coarse && wide < 500, `${wide}`)
    assert.equal(/Android/.test(userAgent), Boolean(android))
  })
  test('he sits on the message box, all of him on the screen, in whole pixels', async () => {
    const at = await until(place, isWhole)
    assert.ok(isWhole(at), JSON.stringify(at))
    const dots = (at.bottom - at.top) * at.sharp / 48
    assert.ok(Math.abs(dots - Math.round(dots)) < 0.02, `${dots}`)
    assert.ok((await until(colors, now => now.has(CHARACTERS[0].body))).has(CHARACTERS[0].body))
  })
  test('the page does not get wider than the screen because of him', async () => {
    assert.equal(await run('return document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0)
  })
  test('he answers a tap, and the page under him does not get it', async () => {
    await run('taps = 0')
    const before = await look()
    await tap(...await him())
    assert.notEqual(await until(look, now => now !== before, 2500), before)
    await wait(500)
    assert.equal(await run('return taps'), 0)
  })
  test('a tap right beside him goes to the page, also after one on him', async () => {
    await run('taps = 0')
    await tap(...await beside())
    assert.equal(await until(() => run('return taps'), now => now === 1), 1)
    await tap(...await him())
    await wait(700)
    await tap(...await beside())
    assert.equal(await until(() => run('return taps'), now => now === 2), 2)
  })
  test('a tap on him leaves the cursor in the message box', async () => {
    const typing = () => run("return document.activeElement?.dataset.testid === 'chat-input'")
    await run(`document.querySelector('[data-testid="chat-input"]').focus()`)
    assert.equal(await typing(), true)
    await until(place, isOn)
    await tap(...await him())
    await wait(500)
    assert.equal(await typing(), true)
    await run('document.activeElement.blur()')
  })
  test('a finger that moves over him to scroll the page does not leave him in the way', async () => {
    const [x, y] = await him()
    const move = (x, y) => ({ type: 'pointerMove', duration: 100, x: Math.round(x), y: Math.round(y) })
    await touch([{ ...move(x - 60, y), duration: 0 }, { type: 'pointerDown', button: 0 }, move(x - 20, y), move(x, y), { type: 'pointerUp', button: 0 }])
    await wait(700)
    assert.equal(await run("return document.querySelector('busy-critters').style.pointerEvents"), 'none')
  })
  test('a finger that stays on him opens the outfits, and a tap picks one', async () => {
    const menu = () => run("const one = document.querySelector('busy-critters[data-menu]')?.getBoundingClientRect(); return one ? { x: one.x, y: one.y, right: one.right, bottom: one.bottom } : null")
    const [x, y] = (await him()).map(Math.round)
    await touch([{ type: 'pointerMove', duration: 0, x, y }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 1500 }, { type: 'pointerUp', button: 0 }])
    const at = await until(menu, Boolean, 3000)
    assert.ok(at !== null && at.x >= 0 && at.y >= 0 && at.right <= await run('return innerWidth'), JSON.stringify(at))
    const [before, taps] = [await look(), await run('return taps')]
    // The first of them, the chef.
    await tap(at.x + 40, at.y + 40)
    assert.equal(await until(menu, now => now === null, 3000), null)
    assert.notEqual(await until(look, now => now !== before, 2500), before)
    assert.equal(await run('return taps'), taps)
  })
  if (android) for (const [query, how] of [['', 'lies over the page'], ['?resizes', 'makes the page smaller']]) test(`with the keyboard up he is on the message box, when it ${how}`, async () => {
    const isUp = () => /mInputShown=true/.test(adb('shell', 'dumpsys', 'input_method'))
    // It may be on its way out already, from the test before. The key would then leave Firefox instead.
    const away = async () => { if (await until(isUp, now => !now, 3000)) adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); return until(isUp, now => !now, 15_000) }
    await toFront('before the keyboard')
    await away()
    await toFront('once the last keyboard was gone')
    await go(query)
    // A page that opens just after a keyboard went can still be as small as with it, for a moment.
    const tall = await until(() => run('return innerHeight / innerWidth'), now => now > 1.5)
    assert.ok(tall > 1.5, `${tall}`)
    await until(place, isOn)
    // Also where a computer's keyboard seems to be connected, as with an emulator.
    adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1')
    // A finger on the glass, and not only in the page: the keyboard comes up for nothing less. A busy emulator misses some.
    const press = async () => {
      if (isUp()) return true
      const spot = await run(`
        const { left, top } = document.querySelector('[data-testid="chat-input"]').getBoundingClientRect()
        return [mozInnerScreenX + left + 40, mozInnerScreenY + top + 15].map(one => String(Math.round(one * devicePixelRatio)))`)
      adb('shell', 'input', 'tap', ...spot)
      return until(isUp, Boolean, 4000)
    }
    assert.equal(await until(press, Boolean, 20_000), true, `the keyboard is there. In front: ${front()}`)
    await wait(1500)
    // He can be seen: above the keyboard, and not over the top of what is left of the page. Firefox moves the page up to the
    // message box by itself, and on a busy emulator only a while after the keyboard is there.
    const both = async () => [await place(), await run('const { offsetTop, height } = visualViewport; return { offsetTop, height }')]
    const isSeen = ([him, view]) => isOn(him) && him.bottom <= view.offsetTop + view.height && him.bottom > view.offsetTop
    const seen = await until(both, isSeen, 10_000)
    assert.ok(isSeen(seen), JSON.stringify(seen))
    assert.equal(await away(), false)
    await wait(1000)
    assert.ok(isOn(await until(place, isOn)))
  })
  else test('with a keyboard under the message box he goes up with it, and down again', async () => {
    const { bottom } = await place()
    await run("document.querySelector('#box').style.bottom = '320px'")
    const up = await until(place, now => isOn(now) && now.bottom < bottom - 250)
    assert.ok(isOn(up) && up.bottom < bottom - 250, JSON.stringify(up))
    await resize(WIDTH, HEIGHT - 300)
    await run("document.querySelector('#box').style.bottom = '20px'")
    const at = await until(place, isWhole)
    assert.ok(isWhole(at), JSON.stringify(at))
    await resize(WIDTH, HEIGHT)
  })
  test('the phone turned on its side, and back', async () => {
    const turn = async isWide => {
      if (!android) return resize(...(isWide ? [HEIGHT, WIDTH] : [WIDTH, HEIGHT]))
      adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0')
      adb('shell', 'settings', 'put', 'system', 'user_rotation', isWide ? '1' : '0')
    }
    for (const isWide of [true, false]) {
      await turn(isWide)
      assert.equal(await until(() => run('return innerWidth > innerHeight'), now => now === isWide, 20_000), isWide)
      const at = await until(place, isWhole)
      assert.ok(isWhole(at), JSON.stringify(at))
    }
  })
  test('he acts out an answer, and the page gets all of it', async () => {
    await run("acts.length = 0; void send('whole')")
    const acts = await until(() => run('return acts'), now => now.includes('done'), 15_000)
    assert.deepEqual(acts.filter(one => one !== 'idle' && one !== 'think'), ACTS)
    assert.equal(await until(() => run('return window.got'), Boolean), WHOLE)
  })
  // On Android the settings are a page of their own, as wide as the screen, and not a small window at the toolbar.
  test('the settings fit on the screen, and a finger can use them', async () => {
    await driver.get(POPUP)
    assert.equal(await until(() => run("return document.querySelectorAll('#characters label').length"), now => now === CHARACTERS.length), CHARACTERS.length)
    if (!android) await resize(320, HEIGHT)
    const fits = async () => {
      const { over, low, wide } = await run(`
        const all = [...document.querySelectorAll('label, button, footer a')].map(one => one.getBoundingClientRect()).filter(({ width }) => width > 0)
        return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, low: Math.min(...all.map(one => one.height)), wide: Math.max(...all.map(one => one.right)) }`)
      assert.equal(over, 0)
      assert.ok(wide <= await run('return innerWidth'))
      assert.ok(low >= 44, `the lowest thing to tap is ${low} pixels high`)
    }
    await fits()
    for (const value of ['outfit', 'hat']) {
      await run(`document.querySelector('input[value="${value}"]').click()`)
      await fits()
    }
    await run(`document.querySelector('input[value="critter"]').click()`)
    const spot = await run(`const one = document.querySelector('label:has(input[value="owl"])'); one.scrollIntoView({ block: 'center' }); const { left, top, width, height } = one.getBoundingClientRect(); return [left + width / 2, top + height / 2]`)
    await tap(...spot)
    assert.equal(await until(() => run(`return document.querySelector('input[value="owl"]').checked`), Boolean), true)
    if (!android) await resize(WIDTH, HEIGHT)
    await go()
    const { body } = CHARACTERS.find(({ id }) => id === 'owl')
    assert.ok((await until(colors, now => now.has(body))).has(body))
  })
})

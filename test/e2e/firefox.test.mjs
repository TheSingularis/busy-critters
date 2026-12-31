/** The built extension in a real Firefox. Selenium finds the browser and its driver, or gets them. */
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { By } from 'selenium-webdriver'
import firefox from 'selenium-webdriver/firefox.js'
import { open, POPUP } from './gecko.mjs'
import { ACTS, GROK_ACTS, THREAD_ACTS, until, WHOLE } from './server.mjs'

let browser, server, driver, file, addon
before(async () => {
  browser = await open({ args: ['--width=900', '--height=600'] })
  ;({ server, driver, file, addon } = browser)
  await driver.get(server.url)
})
after(() => browser?.close())
const act = () => driver.executeScript("return document.querySelector('busy-critters')?.dataset.act")

describe('in Firefox', { timeout: 120_000 }, () => {
  test('he turns up on the message box', async () => {
    const gap = await until(() => driver.executeScript(`
      const host = document.querySelector('busy-critters')
      if (host === null || getComputedStyle(host).display === 'none') return null
      return Math.abs(host.getBoundingClientRect().bottom - document.querySelector('#box').getBoundingClientRect().top)`), found => found !== null)
    assert.ok(gap !== null && gap < 1, `${gap}`)
  })
  test('he acts out an answer, and the page gets all of it', async () => {
    await driver.executeScript("void send('whole')")
    const acts = []
    await until(act, now => { if (acts.at(-1) !== now) acts.push(now); return now === 'done' })
    assert.deepEqual(acts.filter(one => one !== 'idle' && one !== 'think'), ACTS)
    assert.equal(await until(() => driver.executeScript('return window.got'), Boolean), WHOLE)
  })
  test('no words of it are passed on', async () => {
    const said = await driver.executeScript('return said.join()')
    assert.match(said, /web_search/)
    assert.doesNotMatch(said, /PRIVATE/)
  })
  for (const how of ['stream', 'socket', 'events', 'project']) test(`he acts out a thread that comes by ${how}`, async () => {
    await driver.executeScript(`acts.length = 0; void follow('${how}')`)
    const acts = await until(() => driver.executeScript('return acts'), now => now.includes('done'))
    assert.deepEqual(acts.filter(one => one !== 'think'), THREAD_ACTS)
  })
  test('he goes by the page when nothing else tells', async () => {
    await driver.executeScript('acts.length = 0; write()')
    const acts = await until(() => driver.executeScript('return acts'), now => now.includes('done'), 12_000)
    assert.deepEqual(acts, ['ponder', 'reply', 'done'])
  })
  // Firefox itself keeps a request open after its reader is cancelled, also without any extension. So only this much here.
  test('when the page stops reading he pauses', async () => {
    await driver.executeScript("void send('hang')")
    assert.equal(await until(act, now => now === 'web'), 'web')
    await new Promise(done => setTimeout(done, 800))
    await driver.executeScript('void reader.cancel()')
    assert.equal(await until(act, now => now === 'pause'), 'pause')
  })
  test('when the page aborts the request he pauses, and it closes', async () => {
    const { closed } = server.state
    await driver.executeScript("void send('hang')")
    assert.equal(await until(act, now => now === 'web'), 'web')
    await new Promise(done => setTimeout(done, 800))
    await driver.executeScript('stopper.abort()')
    assert.equal(await until(act, now => now === 'pause'), 'pause')
    assert.equal(await until(() => server.state.closed, now => now > closed), closed + 1)
  })
  test('a page that is opened while a thread only thinks has its helper', async () => {
    await driver.get(`${server.url}?early`)
    assert.equal(await until(act, now => now === 'team'), 'team')
    await driver.get(server.url)
    assert.equal(await until(act, now => now === 'idle'), 'idle')
  })
  test('a right click on him opens the outfits, and the one that is picked is kept', async () => {
    const menu = () => driver.executeScript("const one = document.querySelector('busy-critters[data-menu]')?.getBoundingClientRect(); return one ? { x: one.x, y: one.y } : null")
    const move = (x, y) => driver.actions({ async: true }).move({ x: Math.round(x), y: Math.round(y), duration: 0 })
    const at = await until(async () => {
      const [x, y] = await driver.executeScript("const { right, bottom } = document.querySelector('busy-critters').getBoundingClientRect(); return [right - 102, bottom - 18]")
      await move(x - 1, y).perform()
      // A click that misses him, as he is down behind the box, takes the cursor away.
      await driver.executeScript("document.querySelector('[data-testid=\"chat-input\"]').focus()")
      await move(x, y).contextClick().perform()
      return menu()
    }, Boolean)
    assert.ok(at)
    // The first of them, the chef.
    await move(at.x + 40, at.y + 40).click().perform()
    assert.equal(await until(menu, now => now === null), null)
    assert.equal(await driver.executeScript('return document.activeElement.dataset.testid'), 'chat-input')
    const page = await driver.getWindowHandle()
    await driver.switchTo().newWindow('tab')
    await driver.get(POPUP)
    await driver.executeScript("document.querySelector('[name=view][value=outfit]').click()")
    assert.equal(await driver.executeScript("return document.querySelector('#pieces :checked')?.value"), 'Chef')
    await driver.findElement(By.id('remove')).click()
    await driver.close()
    await driver.switchTo().window(page)
  })
  // Firefox stops the extension's own script at once, so that one can't clean up. It also starts a new version in open tabs.
  const count = () => driver.executeScript("return document.querySelectorAll('busy-critters').length")
  const starts = async () => {
    await driver.executeScript("said.length = 0; window.got = undefined; void send('whole')")
    assert.equal(await until(() => driver.executeScript('return window.got'), Boolean), WHOLE)
    return driver.executeScript(`return said.filter(one => one.includes('"start"')).length`)
  }
  test('he survives the page being left and come back to', async () => {
    await driver.get(server.url.replace('new', 'bare'))
    await new Promise(done => setTimeout(done, 1500))
    await driver.navigate().back()
    await new Promise(done => setTimeout(done, 2500))
    assert.equal(await count(), 1)
    assert.equal(await starts(), 1)
  })
  test('without access to the site, the settings offer to allow it, and then say to reload', async () => {
    await driver.setContext(firefox.Context.CHROME)
    await driver.executeAsyncScript(`
      const [id, done] = arguments
      // Firefox's own question is outside the page, so here it is answered with yes at once.
      Services.prefs.setBoolPref('extensions.webextOptionalPermissionPrompts', false)
      const { ExtensionPermissions } = ChromeUtils.importESModule('resource://gre/modules/ExtensionPermissions.sys.mjs')
      ExtensionPermissions.remove(id, { permissions: [], origins: ['https://claude.ai/*'] }, WebExtensionPolicy.getByID(id).extension).then(() => done())`, addon)
    await driver.setContext(firefox.Context.CONTENT)
    // It takes a moment until every part of Firefox knows.
    assert.equal(await until(async () => {
      await driver.get(server.url)
      await new Promise(done => setTimeout(done, 1000))
      return count()
    }, now => now === 0), 0)
    const page = await driver.getWindowHandle()
    await driver.switchTo().newWindow('tab')
    const settings = await driver.getWindowHandle()
    await driver.get(POPUP)
    const shown = () => driver.executeScript("return ['access', 'reload'].filter(id => !document.getElementById(id).hidden).join()")
    assert.equal(await until(shown, now => now === 'access'), 'access')
    await driver.findElement(By.id('allow')).click()
    assert.equal(await until(shown, now => now === 'reload'), 'reload')
    await driver.switchTo().window(page)
    await driver.navigate().refresh()
    assert.equal(await until(count, now => now === 1), 1)
    await driver.switchTo().window(settings)
    await driver.navigate().refresh()
    await new Promise(done => setTimeout(done, 1000))
    assert.equal(await shown(), '')
    await driver.close()
    await driver.switchTo().window(page)
  })
  test('another site has nobody until it is turned on in the settings, and nobody once it is off again', async () => {
    const page = await driver.getWindowHandle()
    const grok = server.url.replace('claude.ai', 'grok.com').replace('new', 'c/conv1')
    const visit = async is => until(async () => {
      await driver.get(grok)
      await new Promise(done => setTimeout(done, 1500))
      return count()
    }, now => now === is)
    assert.equal(await visit(0), 0)
    await driver.switchTo().newWindow('tab')
    const settings = await driver.getWindowHandle()
    await driver.get(POPUP)
    await driver.findElement(By.css('summary')).click()
    const box = () => driver.findElement(By.id('site-grok'))
    await (await box()).click()
    assert.equal(await until(() => driver.executeScript("return document.querySelector('#reload').hidden ? '' : document.querySelector('#reload').textContent"), Boolean), 'Reload your open Grok tabs to see your critter.')
    assert.equal(await (await box()).isSelected(), true)
    await driver.switchTo().window(page)
    assert.equal(await visit(1), 1)
    await driver.executeScript("acts.length = 0; connect('/ws/mgw/')")
    assert.deepEqual((await until(() => driver.executeScript('return acts'), now => now.includes('done'))).filter(one => one !== 'think'), GROK_ACTS)
    await driver.switchTo().window(settings)
    await driver.navigate().refresh()
    assert.equal(await until(async () => (await box()).isSelected(), Boolean), true)
    await (await box()).click()
    await driver.switchTo().window(page)
    assert.equal(await until(count, now => now === 0), 0)
    assert.equal(await visit(0), 0)
    await driver.switchTo().window(settings)
    await driver.close()
    await driver.switchTo().window(page)
    await driver.get(server.url)
    assert.equal(await until(count, now => now === 1), 1)
    // `tap.ts` asks twice a second who is there, and only clears up after someone it has heard.
    await new Promise(done => setTimeout(done, 1000))
  })
  test('when the extension is removed he goes, and the page still works', async () => {
    await driver.uninstallAddon(addon)
    assert.equal(await until(count, now => now === 0), 0)
    assert.equal(await starts(), 0)
  })
  test('installed again he is back, once', async () => {
    addon = await driver.installAddon(file, true)
    assert.equal(await until(count, now => now === 1), 1)
    assert.equal(await until(act, now => now === 'idle'), 'idle')
    assert.equal(await starts(), 1)
  })
  test('a new version takes over from the one that is there', async () => {
    await driver.installAddon(file, true)
    await new Promise(done => setTimeout(done, 2500))
    assert.equal(await count(), 1)
    assert.equal(await starts(), 1)
    assert.equal(await until(act, now => now === 'done'), 'done')
  })
  test('what an older version left in the page is not heard, and stops nothing', async () => {
    await driver.uninstallAddon(addon)
    assert.equal(await until(count, now => now === 0), 0)
    // As 0.2.0 calls its messages, and with a report that can't be replaced, as in two test builds.
    await driver.executeScript(`
      Object.defineProperty(window, 'busyCritters', { value: () => 'old' })
      window.old = setInterval(() => postMessage({ from: 'busy-critters', news: { k: 'start', id: 1 } }, '*'), 50)`)
    addon = await driver.installAddon(file, true)
    assert.equal(await until(count, now => now === 1), 1)
    await new Promise(done => setTimeout(done, 1000))
    assert.equal(await act(), 'idle')
    await driver.executeScript('acts.length = 0')
    await driver.executeScript("clearInterval(old); void send('whole')")
    assert.ok((await until(() => driver.executeScript('return acts'), now => now.includes('done'))).includes('web'))
  })
})

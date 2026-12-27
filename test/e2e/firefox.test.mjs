/** The built extension in a real Firefox. Selenium finds the browser and its driver, or gets them. */
import assert from 'node:assert/strict'
import { writeFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { after, before, describe, test } from 'node:test'
import { join } from 'node:path'
import { Builder } from 'selenium-webdriver'
import firefox from 'selenium-webdriver/firefox.js'
import { ROOT } from '../../scripts/lib.mjs'
import { zip } from '../../scripts/files.mjs'
import { ACTS, serve, THREAD_ACTS, until, WHOLE } from './server.mjs'

let server, driver, dir, file, addon
before(async () => {
  server = await serve()
  dir = mkdtempSync(join(tmpdir(), 'busy-critters-'))
  const from = join(ROOT, 'dist/firefox')
  file = join(dir, 'busy-critters.xpi')
  writeFileSync(file, zip(readdirSync(from).map(name => [name, readFileSync(join(from, name))])))
  const options = new firefox.Options().addArguments('-headless', '--width=900', '--height=600')
    // Finds claude.ai on this computer, and takes the certificate made for it.
    .setPreference('network.dns.localDomains', 'claude.ai')
    .setPreference('network.stricttransportsecurity.preloadlist', false)
    .setPreference('network.proxy.type', 0)
  options.setAcceptInsecureCerts(true)
  driver = await new Builder().forBrowser('firefox').setFirefoxOptions(options).build()
  addon = await driver.installAddon(file, true)
  await driver.get(server.url)
})
after(async () => {
  await driver?.quit()
  server?.close()
  if (dir) rmSync(dir, { recursive: true, force: true })
})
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

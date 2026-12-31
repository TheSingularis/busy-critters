/**
 * The other sites in a real Chromium, on pages that stand in for them. The browser's own question can't be answered here, so
 * this copy of the extension has their access from the start. The Firefox tests go through the settings.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright-core'
import { ROOT } from '../../scripts/lib.mjs'
import { GROK_ACTS, HOSTS, serve, until, wait } from './server.mjs'

const extension = realpathSync(mkdtempSync(join(tmpdir(), 'busy-critters-')))
const id = [...createHash('sha256').update(extension).digest('hex').slice(0, 32)].map(digit => String.fromCharCode(97 + parseInt(digit, 16))).join('')
let server, browser, settings
const errors = []
before(async () => {
  cpSync(join(ROOT, 'dist/chromium'), extension, { recursive: true })
  const manifest = JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8'))
  manifest.host_permissions.push(...HOSTS.map(host => `https://${host}/*`))
  writeFileSync(join(extension, 'manifest.json'), JSON.stringify(manifest))
  server = await serve()
  browser = await chromium.launchPersistentContext('', {
    ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chromium' }),
    headless: true,
    ignoreHTTPSErrors: true,
    viewport: { width: 900, height: 500 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, `--host-resolver-rules=${['claude.ai', ...HOSTS].map(host => `MAP ${host} 127.0.0.1`).join()}`, '--no-proxy-server'],
  })
  settings = await browser.newPage()
  settings.on('pageerror', error => errors.push(error.message))
  await settings.goto(`chrome-extension://${id}/popup.html`)
})
after(async () => {
  await browser?.close()
  server?.close()
  rmSync(extension, { recursive: true, force: true })
})
const open = async (host, path = '') => {
  const page = await browser.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(server.url.replace('claude.ai', host).replace('new', path))
  return page
}
const count = page => page.locator('busy-critters').count()
const turn = async sites => {
  await settings.evaluate(sites => chrome.storage.local.set({ sites }), sites)
  const wanted = Object.values(sites).filter(Boolean).length * 2
  assert.equal(await until(() => settings.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length), now => now === wanted), wanted)
}
/** What he does while the page looks as if an answer comes. */
const work = async (page, ...lines) => {
  await until(() => count(page), now => now === 1)
  await wait(500)
  await page.evaluate(lines => { acts.length = 0; void work(...lines) }, lines)
  return until(() => page.evaluate(() => acts), now => now.includes('done'), 15_000)
}

describe('on the other sites, in Chromium', { timeout: 120_000 }, () => {
  test('nobody is there before someone turns a site on', async () => {
    const pages = await Promise.all(HOSTS.map(host => open(host)))
    await wait(1500)
    assert.deepEqual(await Promise.all(pages.map(count)), [0, 0, 0])
    assert.deepEqual(await pages[0].evaluate(() => typeof busyCritters), 'undefined')
    await Promise.all(pages.map(page => page.close()))
  })
  test('once they are on he goes by what each page shows', async () => {
    await turn({ chatgpt: true, gemini: true, grok: true })
    const [chatgpt, gemini, grok] = await Promise.all(HOSTS.map(host => open(host)))
    const [first, second, third] = await Promise.all([
      work(chatgpt, '<div role="status">Thinking</div>', '<span>Searching the web</span>', '<span>Reconnecting...</span>'),
      work(gemini, '<p>A line</p>'),
      work(grok, '<span role="status">Running a command</span>', '<span role="status">Working on 3 tasks, searching the web</span>'),
    ])
    assert.deepEqual(first.filter(one => one !== 'think'), ['ponder', 'web', 'stuck', 'reply', 'done'])
    assert.deepEqual(second, ['ponder', 'reply', 'done'])
    assert.deepEqual(third.filter(one => one !== 'think'), ['command', 'web', 'reply', 'done'])
    for (const page of [chatgpt, gemini, grok]) {
      const gap = await page.evaluate(() => Math.abs(document.querySelector('busy-critters').getBoundingClientRect().bottom - document.querySelector('#box').getBoundingClientRect().top))
      assert.ok(gap < 1, `${gap}`)
      await page.close()
    }
  })
  test('on Grok he goes by its connection', async () => {
    const page = await open('grok.com', 'c/conv1')
    await until(() => count(page), now => now === 1)
    await page.evaluate(() => { acts.length = 0; connect('/ws/mgw/') })
    const acts = await until(() => page.evaluate(() => acts), now => now.includes('done'))
    assert.deepEqual(acts.filter(one => one !== 'think'), GROK_ACTS)
    assert.doesNotMatch(await page.evaluate(() => busyCritters()), /PRIVATE|conv1/)
    await page.close()
  })
  test('a question with a text box of its own does not draw him away from the message box of a bot', async () => {
    const page = await open('grok.com', 'bot/bot1')
    await until(() => count(page), now => now === 1)
    await page.evaluate(() => {
      document.querySelector('[role="textbox"]').className = 'sand-prompt-field'
      document.querySelector('main').innerHTML = '<div style="margin:40px;padding:12px;border:1px solid;border-radius:16px"><textarea></textarea><button>Skip</button><button>Next</button></div>'
    })
    await wait(1500)
    const gap = await page.evaluate(() => Math.abs(document.querySelector('busy-critters').getBoundingClientRect().bottom - document.querySelector('#box').getBoundingClientRect().top))
    assert.ok(gap < 1, `${gap}`)
    await page.close()
  })
  test('the settings show which are on, and turning one off takes him away at once', async () => {
    const [chatgpt, grok] = await Promise.all(['chatgpt.com', 'grok.com'].map(host => open(host)))
    assert.deepEqual([await until(() => count(chatgpt), now => now === 1), await until(() => count(grok), now => now === 1)], [1, 1])
    await settings.reload()
    const box = settings.locator('#site-grok')
    assert.equal(await until(() => box.isChecked(), Boolean), true)
    assert.equal(await settings.locator('#site-webui').isChecked(), false)
    await box.click()
    assert.equal(await until(() => count(grok), now => now === 0), 0)
    assert.equal(await count(chatgpt), 1)
    assert.equal(await grok.evaluate(() => typeof busyCritters), 'undefined')
    await Promise.all([chatgpt, grok].map(page => page.close()))
  })
  test('an Open WebUI needs an address first', async () => {
    await settings.locator('#site-webui').click()
    assert.equal(await settings.locator('#wrong').isVisible(), true)
    assert.equal(await until(() => settings.locator('#site-webui').isChecked(), is => !is), false)
    await settings.locator('#address').fill('https://claude.ai')
    await settings.locator('#site-webui').click()
    assert.equal(await settings.locator('#wrong').isVisible(), true)
  })
  test('nothing went wrong on the way', () => assert.deepEqual(errors, []))
})

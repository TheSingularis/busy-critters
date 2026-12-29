/** Starts Firefox with the built extension in it: the one on this computer, or Firefox for Android on a device that `adb` can reach. */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Builder } from 'selenium-webdriver'
import firefox from 'selenium-webdriver/firefox.js'
import { Command } from 'selenium-webdriver/lib/command.js'
import { zip } from '../../scripts/files.mjs'
import { ROOT } from '../../scripts/lib.mjs'
import { TARGETS } from '../../scripts/targets.mjs'
import { HOSTS, serve } from './server.mjs'

/** Firefox gives each extension an address made at random, unless it finds one here. */
const UUID = 'b5d1c0de-0000-4000-8000-000000000001'
export const POPUP = `moz-extension://${UUID}/popup.html`
export const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' })

export const open = async ({ android, args = [], prefs = {} }) => {
  const server = await serve()
  const dir = mkdtempSync(join(tmpdir(), 'busy-critters-'))
  const close = async driver => {
    try {
      await driver?.quit()
    } catch (error) {
      // On Android, Firefox can be gone before its answer to this has come. It was only told to go.
      if (!android || !error.message.includes('Failed to decode response from marionette')) throw error
    } finally {
      server.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }
  try {
    const from = join(ROOT, 'dist/firefox')
    const file = join(dir, 'busy-critters.xpi')
    writeFileSync(file, zip(readdirSync(from).map(name => [name, readFileSync(join(from, name))])))
    const options = new firefox.Options()
    options.setAcceptInsecureCerts(true)
    const all = {
      // Finds claude.ai and the others on this computer, and takes the certificate made for it.
      'network.dns.localDomains': ['claude.ai', ...HOSTS].join(),
      'network.stricttransportsecurity.preloadlist': false,
      'network.proxy.type': 0,
      'extensions.webextensions.uuids': JSON.stringify({ [TARGETS.firefox.browser_specific_settings.gecko.id]: UUID }),
      ...prefs,
    }
    for (const [name, value] of Object.entries(all)) options.setPreference(name, value)
    if (android) {
      options.enableMobile(android)
      // Or Firefox starts with its welcome pages, and never gets to ours. geckodriver's notes for 0.37 say so.
      options.get('moz:firefoxOptions').androidIntentArguments = ['-a', 'android.intent.action.VIEW', '-d', 'about:blank', '--ez', 'automationtest', 'true']
      // The device's own port of this number is then the test page's.
      adb('reverse', `tcp:${server.port}`, `tcp:${server.port}`)
    } else options.addArguments('-headless', ...args)
    const start = () => new Builder().forBrowser('firefox').setFirefoxOptions(options)
      // Without system access the settings can't be opened, as they are a page of the extension's own. Selenium's own search for
      // the driver also finds the Firefox on this computer, and geckodriver takes no orders for two.
      .setFirefoxService(new firefox.ServiceBuilder(android && 'geckodriver').addArguments('--allow-system-access')).build()
    // An emulator that has only just started may be too busy to answer in time.
    const driver = await (android ? start().catch(start) : start())
    try {
      const install = () => {
        if (!android) return driver.installAddon(file, true)
        // From a file that stays. When it is sent along instead, older versions, such as 146, delete it as soon as it is
        // installed, and then have no scripts to run.
        const there = '/data/local/tmp/busy-critters.xpi'
        adb('push', file, there)
        adb('shell', 'chmod', '644', there)
        return driver.execute(new Command('install addon').setParameter('path', there).setParameter('temporary', true))
      }
      const addon = await install()
      /** What Firefox itself thinks of the extension, for when it does nothing. */
      const state = async () => {
        await driver.setContext(firefox.Context.CHROME)
        try {
          return await driver.executeScript(`
            const policy = WebExtensionPolicy.getByID(arguments[0])
            return { version: Services.appinfo.version, isRunning: policy?.active, origins: policy?.allowedOrigins.patterns.map(({ pattern }) => pattern), scripts: policy?.contentScripts.length }`, addon)
        } finally {
          await driver.setContext(firefox.Context.CONTENT)
        }
      }
      return { server, driver, file, addon, state, close: () => close(driver) }
    } catch (error) {
      await driver.quit()
      throw error
    }
  } catch (error) {
    await close()
    throw error
  }
}

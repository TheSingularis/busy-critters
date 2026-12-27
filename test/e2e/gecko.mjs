/** Starts Firefox with the built extension in it: the one on this computer, or Firefox for Android on a device that `adb` can reach. */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Builder } from 'selenium-webdriver'
import firefox from 'selenium-webdriver/firefox.js'
import { zip } from '../../scripts/files.mjs'
import { ROOT } from '../../scripts/lib.mjs'
import { TARGETS } from '../../scripts/targets.mjs'
import { serve, wait } from './server.mjs'

/** Firefox gives each extension an address made at random, unless it finds one here. */
const UUID = 'b5d1c0de-0000-4000-8000-000000000001'
export const POPUP = `moz-extension://${UUID}/popup.html`
export const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' })

export const open = async ({ android, args = [], prefs = {} }) => {
  const server = await serve()
  const dir = mkdtempSync(join(tmpdir(), 'busy-critters-'))
  const close = async driver => {
    await driver?.quit()
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
  try {
    const from = join(ROOT, 'dist/firefox')
    const file = join(dir, 'busy-critters.xpi')
    writeFileSync(file, zip(readdirSync(from).map(name => [name, readFileSync(join(from, name))])))
    const options = new firefox.Options()
    options.setAcceptInsecureCerts(true)
    const all = {
      // Finds claude.ai on this computer, and takes the certificate made for it.
      'network.dns.localDomains': 'claude.ai',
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
    const driver = await new Builder().forBrowser('firefox').setFirefoxOptions(options)
      // Without system access the settings can't be opened, as they are a page of the extension's own. Selenium's own search for
      // the driver also finds the Firefox on this computer, and geckodriver takes no orders for two.
      .setFirefoxService(new firefox.ServiceBuilder(android && 'geckodriver').addArguments('--allow-system-access')).build()
    try {
      const addon = await driver.installAddon(file, true)
      /** What Firefox itself thinks of the extension, for when it does nothing. */
      const state = async () => {
        await driver.setContext(firefox.Context.CHROME)
        try {
          return await Promise.race([wait(10_000).then(() => 'no answer'), driver.executeAsyncScript(`
            const [id, done] = arguments
            const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs')
            AddonManager.getAddonByID(id).then(addon => {
              const policy = WebExtensionPolicy.getByID(id)
              done({
                version: Services.appinfo.version, isActive: addon?.isActive, userDisabled: addon?.userDisabled, appDisabled: addon?.appDisabled,
                isRunning: policy?.active, origins: policy?.allowedOrigins.patterns.map(({ pattern }) => pattern), scripts: policy?.contentScripts.length })
            }, error => done(String(error)))`, addon)])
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

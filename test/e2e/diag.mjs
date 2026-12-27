import { writeFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Builder } from 'selenium-webdriver'
import firefox from 'selenium-webdriver/firefox.js'
import { ROOT } from '../../scripts/lib.mjs'
import { zip } from '../../scripts/files.mjs'
import { serve, wait } from './server.mjs'
const server = await serve()
const U = "/api/organizations/o/chat_conversations/c/completion?hang"
const cases = {
  'plain cancel': `const r=await fetch('${U}',{method:'POST',body:'{}'});const d=r.body.getReader();await d.read();await new Promise(k=>setTimeout(k,900));await d.cancel()`,
  'clone, cancel both': `const r=await fetch('${U}',{method:'POST',body:'{}'});const c=r.clone().body.getReader();const d=r.body.getReader();await d.read();await c.read();await new Promise(k=>setTimeout(k,900));d.cancel();c.cancel()`,
  'abort': `const a=new AbortController();const r=await fetch('${U}',{method:'POST',body:'{}',signal:a.signal});const d=r.body.getReader();await d.read();await new Promise(k=>setTimeout(k,900));a.abort()`,
  'clone, abort': `const a=new AbortController();const r=await fetch('${U}',{method:'POST',body:'{}',signal:a.signal});const c=r.clone().body.getReader();const d=r.body.getReader();await d.read();await new Promise(k=>setTimeout(k,900));a.abort()`,
}
for (const withIt of [false, true]) {
  const o = new firefox.Options().addArguments('-headless').setPreference('network.dns.localDomains', 'claude.ai').setPreference('network.stricttransportsecurity.preloadlist', false).setPreference('network.proxy.type', 0)
  o.setAcceptInsecureCerts(true)
  const driver = await new Builder().forBrowser('firefox').setFirefoxOptions(o).build()
  console.log('DIAG version', (await driver.getCapabilities()).get('browserVersion'))
  if (withIt) { const f = join(mkdtempSync(join(tmpdir(), 'd-')), 'x.xpi'); const d = join(ROOT, 'dist/firefox'); writeFileSync(f, zip(readdirSync(d).map(n => [n, readFileSync(join(d, n))]))); await driver.installAddon(f, true) }
  for (const [name, code] of Object.entries(cases)) {
    await driver.get(server.url); await wait(1200)
    const before = server.state.closed
    await driver.executeScript(`(async()=>{${code}})().catch(e=>{window.oops=String(e)})`)
    let at = null; const t = Date.now()
    while (Date.now() - t < 12000) { if (server.state.closed > before) { at = Date.now() - t; break } await wait(50) }
    console.log('DIAG', withIt ? 'with extension' : 'bare', '|', name, '| closed after', at, '| error', await driver.executeScript('return window.oops'), '| ends', await driver.executeScript("return said.filter(s=>s.includes('end')||s.includes('letGo')).join()"))
  }
  await driver.quit()
}
server.close(); process.exit()

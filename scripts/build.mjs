import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { lock, prepare, ROOT, UP, VERSION } from './lib.mjs'
import { TARGETS } from './targets.mjs'

// `--as-is` builds whatever is in .upstream now: for work on the patches, and for the source package, which brings it along.
if (!process.argv.includes('--as-is')) prepare(lock().commit)
const hooks = join(UP, 'hooks')
const overlay = {
  name: 'overlay',
  setup(on) {
    // Upstream modules that ask for these get ours. Our own files get the real ones.
    on.onResolve({ filter: /^\.\/(pixels|wardrobe|minis)$/ }, ({ path, importer }) => (importer.startsWith(hooks) ? { path: join(ROOT, path === './pixels' ? 'src/skin.ts' : `src/${path.slice(2)}.ts`) } : undefined))
    on.onResolve({ filter: /^upstream\// }, ({ path }) => ({ path: join(hooks, `${path.slice(9)}.ts`) }))
  },
}
const shared = { bundle: true, target: ['chrome111', 'firefox140', 'safari18'], plugins: [overlay], logLevel: 'warning', tsconfigRaw: '{}', absWorkingDir: ROOT }
const [dist, dev] = [join(ROOT, 'dist'), join(ROOT, 'dist-dev')]
for (const dir of [dist, dev]) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir)
}
const scripts = await build({ ...shared, format: 'iife', write: false, entryPoints: ['tap', 'content', 'popup', 'background'].map(name => join(ROOT, `src/${name}.ts`)), outdir: dist })
const number = createHash('sha256').update(scripts.outputFiles.map(({ text }) => text).join()).digest('hex').slice(0, 7)
await build({ ...shared, format: 'iife', entryPoints: [join(ROOT, 'src/gallery.ts')], outdir: dev })
await build({ ...shared, format: 'esm', entryPoints: [join(ROOT, 'src/testing.ts')], outfile: join(dev, 'testing.mjs') })
cpSync(join(ROOT, 'src/gallery.html'), join(dev, 'gallery.html'))

const { manifest_version, name, ...rest } = JSON.parse(readFileSync(join(ROOT, 'static/manifest.json'), 'utf8'))
for (const [target, extra] of Object.entries(TARGETS)) {
  const out = join(dist, target)
  cpSync(join(ROOT, 'static'), out, { recursive: true })
  for (const { path, text } of scripts.outputFiles) writeFileSync(join(out, path.slice(dist.length + 1)), text.replace('__BUILD__', `${VERSION} ${number}`))
  for (const file of ['LICENSE', 'NOTICE.md']) cpSync(join(ROOT, file), join(out, file))
  writeFileSync(join(out, 'manifest.json'), `${JSON.stringify({ manifest_version, name, version: VERSION, ...rest, ...extra }, null, 2)}\n`)
}
console.log(`Built ${Object.keys(TARGETS).map(target => `dist/${target}`).join(', ')} and dist-dev/gallery.html.`)

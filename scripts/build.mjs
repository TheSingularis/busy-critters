import { build } from 'esbuild'
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { lock, prepare, ROOT, UP } from './lib.mjs'

// `--as-is` builds whatever is in .upstream now, for work on the patches.
if (!process.argv.includes('--as-is')) prepare(lock().commit)
const hooks = join(UP, 'hooks')
const overlay = {
  name: 'overlay',
  setup(on) {
    // Upstream modules that ask for these get the owl's. The owl's own files get the real ones.
    on.onResolve({ filter: /^\.\/(pixels|wardrobe)$/ }, ({ path, importer }) => (importer.startsWith(hooks) ? { path: join(ROOT, path === './pixels' ? 'src/skin.ts' : 'src/wardrobe.ts') } : undefined))
    on.onResolve({ filter: /^upstream\// }, ({ path }) => ({ path: join(hooks, `${path.slice(9)}.ts`) }))
  },
}
const shared = { bundle: true, target: ['chrome111', 'firefox128'], plugins: [overlay], logLevel: 'warning', tsconfigRaw: '{}' }
const [dist, dev] = [join(ROOT, 'dist'), join(ROOT, 'dist-dev')]
for (const dir of [dist, dev]) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir)
}
await build({ ...shared, format: 'iife', entryPoints: ['tap', 'content'].map(name => join(ROOT, `src/${name}.ts`)), outdir: dist })
await build({ ...shared, format: 'iife', entryPoints: [join(ROOT, 'src/gallery.ts')], outdir: dev })
await build({ ...shared, format: 'esm', entryPoints: [join(ROOT, 'src/testing.ts')], outfile: join(dev, 'testing.mjs') })
cpSync(join(ROOT, 'static'), dist, { recursive: true })
cpSync(join(ROOT, 'LICENSE'), join(dist, 'LICENSE'))
cpSync(join(ROOT, 'src/gallery.html'), join(dev, 'gallery.html'))
if (!existsSync(join(dist, 'manifest.json'))) throw new Error('No manifest')
console.log('Built dist/ (the extension) and dist-dev/gallery.html (every animation).')

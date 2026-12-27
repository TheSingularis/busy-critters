/** Makes what the stores want: a ZIP for each browser engine, and the sources that Mozilla's reviewers build again. */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { zip } from './files.mjs'
import { ROOT, VERSION } from './lib.mjs'
import { TARGETS } from './targets.mjs'

const out = join(ROOT, 'artifacts')
rmSync(out, { recursive: true, force: true })
mkdirSync(out)
const under = (dir, base = dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name)).map(path => [relative(base, path), readFileSync(path)])
const save = (name, files) => {
  writeFileSync(join(out, name), zip(files))
  console.log(`artifacts/${name}`)
}
for (const target of Object.keys(TARGETS)) save(`busy-critters-${target}-${VERSION}.zip`, under(join(ROOT, 'dist', target)))

// Everything in the repository but the pictures, and upstream as it is with our patches on it.
const ours = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(path => path !== '' && existsSync(join(ROOT, path)) && !/^(docs\/|store\/.*\.png|\.github\/)/.test(path))
const theirs = ['hooks', 'types'].flatMap(dir => under(join(ROOT, '.upstream', dir), ROOT)).filter(([path]) => !path.endsWith('.test.tsx'))
save(`busy-critters-source-${VERSION}.zip`, [...ours.map(path => [path, readFileSync(join(ROOT, path))]), ...theirs, ['.upstream/LICENSE', readFileSync(join(ROOT, '.upstream/LICENSE'))]])

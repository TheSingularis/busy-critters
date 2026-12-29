import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { crc32, inflateRawSync } from 'node:zlib'
import { fill, picture, png, zip } from '../../scripts/files.mjs'
import { ROOT, VERSION } from '../../scripts/lib.mjs'
import { TARGETS } from '../../scripts/targets.mjs'
import { OTHERS } from '../../dist-dev/testing.mjs'
import { chunksOf, read } from '../png.mjs'

const manifestOf = target => JSON.parse(readFileSync(join(ROOT, 'dist', target, 'manifest.json'), 'utf8'))
describe('every build', () => {
  for (const target of Object.keys(TARGETS)) test(target, () => {
    const dir = join(ROOT, 'dist', target)
    const manifest = manifestOf(target)
    assert.equal(manifest.version, VERSION)
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/)
    assert.ok(manifest.description.length <= 132, 'the Chrome Web Store takes no more')
    const files = [...Object.values(manifest.icons), manifest.action.default_popup, ...manifest.content_scripts.flatMap(({ js }) => js), 'popup.js', 'background.js', 'LICENSE', 'NOTICE.md']
    for (const file of files) assert.ok(existsSync(join(dir, file)), file)
    assert.deepEqual(readdirSync(dir).sort(), [...files, 'manifest.json'].sort())
    for (const [size, file] of Object.entries(manifest.icons)) assert.deepEqual([read(readFileSync(join(dir, file))).width, read(readFileSync(join(dir, file))).height], [Number(size), Number(size)])
  })
  // A new site here would hold an update back in Firefox and Chrome until people have agreed to it. `scripting` alone asks nobody anything.
  test('asks for storage, scripting and claude.ai, and for nothing else before someone turns it on', () => {
    for (const target of Object.keys(TARGETS)) {
      const { permissions, host_permissions, optional_permissions, optional_host_permissions, content_scripts } = manifestOf(target)
      assert.deepEqual([permissions, host_permissions, optional_permissions], [['storage', 'scripting'], target === 'chromium' ? ['https://claude.ai/*'] : undefined, undefined])
      assert.deepEqual([...new Set(content_scripts.flatMap(({ matches }) => matches))], ['https://claude.ai/*'])
      for (const { host } of OTHERS) if (host !== undefined) assert.ok(optional_host_permissions.includes(`https://${host}/*`), host)
    }
  })
  test('has the notices of both licences', () => {
    const licence = readFileSync(join(ROOT, 'dist/chromium/LICENSE'), 'utf8')
    assert.match(licence, /Copyright \(c\) 2026 samyin999/)
    assert.match(licence, /The above copyright notice and this permission notice shall be included/)
  })
  test('makes no requests and runs no text as code', () => {
    for (const file of ['tap.js', 'content.js', 'popup.js', 'background.js']) assert.doesNotMatch(readFileSync(join(ROOT, 'dist/chromium', file), 'utf8'), /XMLHttpRequest|new (window\.)?(WebSocket|EventSource)\b|sendBeacon|importScripts|\beval\(|new Function|innerHTML/, file)
    for (const file of ['content.js', 'popup.js', 'background.js']) assert.doesNotMatch(readFileSync(join(ROOT, 'dist/chromium', file), 'utf8'), /\bfetch\(|\breplace\(["']fetch/, file)
  })
  test('the lowest Firefox for Android is one that the emulator tests, and the one that people are told', () => {
    const lowest = manifestOf('firefox').browser_specific_settings.gecko_android.strict_min_version
    assert.ok(readFileSync(join(ROOT, '.github/workflows/android.yml'), 'utf8').includes(`firefox: ['${lowest}', latest]`), lowest)
    assert.ok(readFileSync(join(ROOT, 'README.md'), 'utf8').includes(`(Android: ${parseInt(lowest)})`), lowest)
  })
  test('Mozilla is told that no data is collected', () => {
    assert.deepEqual(manifestOf('firefox').browser_specific_settings.gecko.data_collection_permissions, { required: ['none'] })
    assert.equal(manifestOf('chromium').browser_specific_settings, undefined)
  })
})
describe('files', () => {
  test('a ZIP can be read again, and is the same every time', () => {
    const files = [['b/ž.txt', Buffer.from('two')], ['a.txt', Buffer.from('one'.repeat(500))]]
    const made = zip(files)
    assert.equal(createHash('sha256').update(made).digest('hex'), createHash('sha256').update(zip([...files].reverse())).digest('hex'))
    let at = 0
    const found = []
    while (made.readUInt32LE(at) === 0x04034b50) {
      const [crc, size, length] = [made.readUInt32LE(at + 14), made.readUInt32LE(at + 18), made.readUInt16LE(at + 26)]
      const data = inflateRawSync(made.subarray(at + 30 + length, at + 30 + length + size))
      assert.equal(crc32(data), crc)
      found.push([made.toString('utf8', at + 30, at + 30 + length), data.toString()])
      at += 30 + length + size
    }
    assert.deepEqual(found, [['a.txt', 'one'.repeat(500)], ['b/ž.txt', 'two']])
    assert.equal(made.readUInt32LE(at), 0x02014b50)
  })
  test('a PNG has what was drawn on it', () => {
    const one = picture(6, 4)
    fill(one, 1, 1, 2, 2, '#ff8000')
    const made = png([one, one], 80)
    for (const { type, data, crc } of chunksOf(made)) assert.equal(crc32(Buffer.concat([Buffer.from(type), data])), crc)
    assert.deepEqual([...read(made).colors()], ['#ff8000'])
    assert.deepEqual(chunksOf(made).map(({ type }) => type), ['IHDR', 'acTL', 'fcTL', 'IDAT', 'fcTL', 'fdAT', 'IEND'])
  })
})

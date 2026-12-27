/** Writes PNG, animated PNG and ZIP files with nothing but Node.js, the same bytes every time. */
import { crc32, deflateRawSync, deflateSync } from 'node:zlib'

const u32 = (...all) => Buffer.concat(all.map(n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b }))
const u16le = n => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b }
const u32le = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b }
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); return Buffer.concat([u32(data.length), body, u32(crc32(body))]) }

/** An empty picture, and how to draw a rectangle on it. */
export const picture = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) })
export const fill = ({ width, height, data }, x, y, w, h, color) => {
  const n = parseInt(color.slice(1), 16)
  const [x1, y1, x2, y2] = [Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.min(width, Math.round(x + w)), Math.min(height, Math.round(y + h))]
  for (let j = y1; j < y2; j++) for (let i = x1; i < x2; i++) data.set([n >> 16, (n >> 8) & 255, n & 255, 255], (j * width + i) * 4)
}
const packed = ({ width, height, data }) => {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let j = 0; j < height; j++) raw.set(data.subarray(j * width * 4, (j + 1) * width * 4), j * (width * 4 + 1) + 1)
  return deflateSync(raw, { level: 9 })
}
/** One picture, or several of the same size as an animation with so many milliseconds for each. */
export const png = (pictures, ms = 100) => {
  const [first] = pictures
  let n = 0
  const parts = [Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.concat([u32(first.width, first.height), Buffer.from([8, 6, 0, 0, 0])]))]
  if (pictures.length > 1) parts.push(chunk('acTL', u32(pictures.length, 0)))
  pictures.forEach((one, i) => {
    if (pictures.length > 1) parts.push(chunk('fcTL', Buffer.concat([u32(n++, one.width, one.height, 0, 0), Buffer.from([ms >> 8, ms & 255, 3, 232, 0, 0])])))
    parts.push(i === 0 ? chunk('IDAT', packed(one)) : chunk('fdAT', Buffer.concat([u32(n++), packed(one)])))
  })
  return Buffer.concat([...parts, chunk('IEND', Buffer.alloc(0))])
}

/** `files` is a list of names and contents. All are dated 1 January 1980, so that the same files make the same ZIP. */
export const zip = files => {
  const [bodies, index] = [[], []]
  let at = 0
  for (const [name, data] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [path, small] = [Buffer.from(name), deflateRawSync(data, { level: 9 })]
    const about = Buffer.concat([u16le(20), u16le(0x0800), u16le(8), u16le(0), u16le(0x21), u32le(crc32(data)), u32le(small.length), u32le(data.length), u16le(path.length), u16le(0)])
    const body = Buffer.concat([u32le(0x04034b50), about, path, small])
    index.push(Buffer.concat([u32le(0x02014b50), u16le(20), about, u16le(0), u16le(0), u16le(0), u32le(0), u32le(at), path]))
    bodies.push(body)
    at += body.length
  }
  const list = Buffer.concat(index)
  return Buffer.concat([...bodies, list, u32le(0x06054b50), u16le(0), u16le(0), u16le(index.length), u16le(index.length), u32le(list.length), u32le(at), u16le(0)])
}

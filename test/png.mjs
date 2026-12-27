/** Reads the first picture of an 8-bit PNG, to check what was drawn. */
import { inflateSync } from 'node:zlib'

export const chunksOf = data => {
  const all = []
  for (let at = 8; at < data.length;) {
    const length = data.readUInt32BE(at)
    all.push({ type: data.toString('latin1', at + 4, at + 8), data: data.subarray(at + 8, at + 8 + length), crc: data.readUInt32BE(at + 8 + length) })
    at += length + 12
  }
  return all
}
export const read = file => {
  const chunks = chunksOf(file)
  const head = chunks.find(({ type }) => type === 'IHDR').data
  const [width, height, size] = [head.readUInt32BE(0), head.readUInt32BE(4), head[9] === 6 ? 4 : 3]
  const raw = inflateSync(Buffer.concat(chunks.filter(({ type }) => type === 'IDAT').map(({ data }) => data)))
  const row = width * size
  const data = Buffer.alloc(row * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < row; x++) {
    const [a, b, c] = [x < size ? 0 : data[y * row + x - size], y === 0 ? 0 : data[(y - 1) * row + x], x < size || y === 0 ? 0 : data[(y - 1) * row + x - size]]
    const p = a + b - c
    const near = [a, b, c].reduce((best, one) => (Math.abs(p - one) < Math.abs(p - best) ? one : best))
    data[y * row + x] = raw[y * (row + 1) + x + 1] + [0, a, b, (a + b) >> 1, near][raw[y * (row + 1)]]
  }
  const at = (x, y) => `#${data.toString('hex', y * row + x * size, y * row + x * size + 3)}`
  return { width, height, at, colors: () => { const all = new Set(); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (size === 3 || data[y * row + x * size + 3] > 0) all.add(at(x, y)); return all } }
}

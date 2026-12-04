// Generates the Sanas app icon from one geometry: icon.svg (source), PNGs and a multi-size .ico.
// Node only (own rasterizer + zlib), no network. Usage: node scripts/icons/make-icons.mjs [--dry-run]
// Outputs: build/icon.svg, build/icon.ico, build/icon.png (512; electron-builder's buildResources),
// assets/app-icon.png (256; packaged into the asar for BrowserWindow `icon`).
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-DryRun')

// 1024-unit canvas: the "quiet bubble" mark (owner pick, concept 2): an ink speech bubble with
// fading teal sound bars on a teal rounded square.
const TEAL = [0x5a, 0xa7, 0xa0]
const INK = [0x0e, 0x11, 0x13]
const SIZE = 1024
const RADIUS = 230
const BUBBLE = { x0: 190, y0: 250, x1: 834, y1: 670, r: 60 }
const TAIL = [
  [330, 670],
  [500, 670],
  [330, 820],
]
const BAR_W = 56
const BARS = [
  { x: 350, y0: 400, y1: 520 },
  { x: 450, y0: 370, y1: 550 },
  { x: 550, y0: 420, y1: 500 },
  { x: 650, y0: 450, y1: 470 },
]
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`

export function svgSource() {
  const { x0, y0, x1, y1, r } = BUBBLE
  const [[tx0, ty0], [tx1], [, ty2]] = TAIL
  const bubble =
    `M${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}` +
    `H${tx1}L${tx0} ${ty2}V${ty0}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`
  const bars = BARS.map(({ x, y0: a, y1: b }) => `M${x} ${a}V${b}`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="512" height="512">
  <rect width="${SIZE}" height="${SIZE}" rx="${RADIUS}" fill="${hex(TEAL)}"/>
  <path d="${bubble}" fill="${hex(INK)}"/>
  <path d="${bars}" stroke="${hex(TEAL)}" stroke-width="${BAR_W}" stroke-linecap="round"/>
</svg>
`
}

function insideRoundedSquare(x, y) {
  const qx = Math.abs(x - SIZE / 2) - (SIZE / 2 - RADIUS)
  const qy = Math.abs(y - SIZE / 2) - (SIZE / 2 - RADIUS)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= RADIUS
}

function insideTail(x, y) {
  const [a, b, c] = TAIL
  const side = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])
  const s = [side(a, b), side(b, c), side(c, a)]
  return s.every((v) => v >= 0) || s.every((v) => v <= 0)
}

function insideBubble(x, y) {
  const { x0, y0, x1, y1, r } = BUBBLE
  if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
    const dx = Math.max(x0 + r - x, x - (x1 - r), 0)
    const dy = Math.max(y0 + r - y, y - (y1 - r), 0)
    return Math.hypot(dx, dy) <= r
  }
  return insideTail(x, y)
}

function insideBar(x, y) {
  return BARS.some(
    ({ x: bx, y0, y1 }) => Math.hypot(x - bx, Math.max(y0 - y, y - y1, 0)) <= BAR_W / 2,
  )
}

export function rasterize(px, ss = 4) {
  const out = Buffer.alloc(px * px * 4)
  const unit = SIZE / px
  for (let j = 0; j < px; j++) {
    for (let i = 0; i < px; i++) {
      let cover = 0
      let ink = 0
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = (i + (sx + 0.5) / ss) * unit
          const y = (j + (sy + 0.5) / ss) * unit
          if (!insideRoundedSquare(x, y)) continue
          cover++
          if (insideBubble(x, y) && !insideBar(x, y)) ink++
        }
      }
      const o = (j * px + i) * 4
      if (cover === 0) continue
      const t = ink / cover
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(TEAL[k] * (1 - t) + INK[k] * t)
      out[o + 3] = Math.round((cover / (ss * ss)) * 255)
    }
  }
  return out
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, crc])
}

export function encodePng(px, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(px, 0)
  ihdr.writeUInt32BE(px, 4)
  ihdr.set([8, 6, 0, 0, 0], 8)
  const rows = Buffer.alloc(px * (px * 4 + 1))
  for (let y = 0; y < px; y++) rgba.copy(rows, y * (px * 4 + 1) + 1, y * px * 4, (y + 1) * px * 4)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export function encodeIco(pngs) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)
  let offset = 6 + pngs.length * 16
  const entries = pngs.map(({ px, data }) => {
    const e = Buffer.alloc(16)
    e[0] = px === 256 ? 0 : px
    e[1] = px === 256 ? 0 : px
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(data.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += data.length
    return e
  })
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)])
}

function main() {
  const png = (px) => encodePng(px, rasterize(px))
  const icoSizes = [16, 24, 32, 48, 64, 128, 256]
  const files = {
    'build/icon.svg': Buffer.from(svgSource()),
    'build/icon.png': png(512),
    'build/icon.ico': encodeIco(icoSizes.map((px) => ({ px, data: png(px) }))),
    'assets/app-icon.png': png(256),
  }
  for (const [rel, data] of Object.entries(files)) {
    console.log(`${dryRun ? 'would write' : 'write'} ${rel} (${data.length} bytes)`)
    if (dryRun) continue
    const full = join(root, rel)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, data)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
    console.log('OK')
  } catch (err) {
    console.error(err)
    console.log('FAILED')
    process.exit(1)
  }
}

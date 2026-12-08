// Every logo and icon image, built from the trainer's logo: `pnpm icons`.
//
// The master (assets/brand/inside-out-logo.png) is his artwork as he sent it: a navy arc with INSIDE and a
// sage arc with OUT, on opaque white. This script lifts it off the white and writes:
//   src/assets/brand/logo.png, logo-light.png   the in-app logo (his colors / INSIDE near-white for dark themes)
//   public/                                      favicons (the circle alone) and the PWA icons (the full logo)
//   assets/                                      sources for `pnpm native:icons` (iOS and Android icons, splashes)
//   android/.../drawable-*/ic_stat_notify.png    the status-bar notification icon (the circle, white)
// Then run `pnpm native:icons` to rebuild the native projects' icons and splash screens.
// The store images, the Play feature graphic among them, come from `pnpm store:shots`.
//
// The pixel coordinates below (where the lettering runs) are for this artwork.
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const at = (path) => join(root, path)

const MASTER = at('assets/brand/inside-out-logo.png')
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 }
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 }
const SPRUCE = { r: 6, g: 18, b: 22, alpha: 1 } // the default theme's background (#061216)
const LIGHT_INK = [0xf3, 0xf5, 0xf4] // INSIDE and its arc, on dark themes

// Where the lettering crosses the circle: INSIDE sits between the arcs, OUT to the right of them.
const LETTER_ROWS = [286, 396]
const LETTER_COLUMNS = [
  [140, 600],
  [675, Infinity],
]

// ---------- lifting the logo off the white ----------

const { data: src, info } = await sharp(MASTER).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width
const H = info.height
const N = W * H
const ink = (i) => [255 - src[i * 3], 255 - src[i * 3 + 1], 255 - src[i * 3 + 2]] // how far from white
const darkness = (i) => (765 - src[i * 3] - src[i * 3 + 1] - src[i * 3 + 2]) / 3

// Pixels that are clearly one color or the other: navy is far darker than sage, and sage leans green where a
// faded navy edge leans blue.
const NAVY = 0
const SAGE = 1
const seed = new Int8Array(N).fill(-1)
for (let i = 0; i < N; i++) {
  const d = darkness(i)
  if (d > 170) seed[i] = NAVY
  else if (d > 100 && d < 155 && src[i * 3 + 1] - src[i * 3 + 2] > 6) seed[i] = SAGE
}
const median = (values) => values.sort((a, b) => a - b)[values.length >> 1]
const colorOf = (c) => {
  const channels = [[], [], []]
  for (let i = 0; i < N; i++) if (seed[i] === c) for (let k = 0; k < 3; k++) channels[k].push(src[i * 3 + k])
  return channels.map(median)
}
const navy = colorOf(NAVY)
const sage = colorOf(SAGE)

/** Breadth-first flood: each unset pixel takes `value` from its nearest set neighbor, where `may(i, j)` lets it. */
function flood(value, may) {
  let frontier = []
  for (let i = 0; i < N; i++) if (value[i] >= 0) frontier.push(i)
  while (frontier.length) {
    const next = []
    for (const i of frontier) {
      const x = i % W
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j >= 0 && j < N && value[j] < 0 && may(i, j)) {
          value[j] = value[i]
          next.push(j)
        }
      }
    }
    frontier = next
  }
}

// Every pixel belongs to the stroke nearest it, so antialiased edges keep their stroke's color.
const cls = Int8Array.from(seed)
flood(cls, () => true)

// The color a pixel's stroke has there: the sage arc fades lighter toward the bottom, so it's taken from the
// nearest solid (interior) pixel of the same stroke, averaged over 5×5 to smooth out the file's noise.
const isInterior = (i) => {
  const c = seed[i]
  const x = i % W
  return c >= 0 && x >= 2 && x < W - 2 && i >= 2 * W && i < N - 2 * W &&
    seed[i - 2] === c && seed[i + 2] === c && seed[i - 2 * W] === c && seed[i + 2 * W] === c
}
const interior = new Uint8Array(N)
for (let i = 0; i < N; i++) interior[i] = isInterior(i) ? 1 : 0
const solid = new Float32Array(N * 3)
for (let i = 0; i < N; i++) {
  if (!interior[i]) continue
  const x = i % W
  const y = (i / W) | 0
  let n = 0
  const sum = [0, 0, 0]
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const j = (y + dy) * W + x + dx
      if (y + dy < 0 || y + dy >= H || x + dx < 0 || x + dx >= W || !interior[j] || seed[j] !== seed[i]) continue
      for (let k = 0; k < 3; k++) sum[k] += src[j * 3 + k]
      n++
    }
  }
  for (let k = 0; k < 3; k++) solid[i * 3 + k] = sum[k] / n
}
const ref = new Int32Array(N).fill(-1)
for (let i = 0; i < N; i++) if (interior[i]) ref[i] = i
flood(ref, (i, j) => cls[j] === cls[i])
const strokeColor = (i) =>
  ref[i] >= 0 ? [solid[ref[i] * 3], solid[ref[i] * 3 + 1], solid[ref[i] * 3 + 2]] : cls[i] === NAVY ? navy : sage

// Alpha: how much of that color the pixel holds over white.
const alpha = new Float32Array(N)
const color = new Uint8Array(N * 3)
for (let i = 0; i < N; i++) {
  const s = strokeColor(i)
  const d = ink(i)
  const f = s.map((v) => 255 - v)
  const a = (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / (f[0] * f[0] + f[1] * f[1] + f[2] * f[2])
  alpha[i] = a < 0.04 ? 0 : a > 0.96 ? 1 : a
  color.set(s.map(Math.round), i * 3)
}

/**
 * The logo as RGBA, cropped to what's drawn. `navyAs`/`sageAs` recolor a stroke (null keeps its own colors);
 * `keep` leaves pixels out.
 */
async function render(navyAs, sageAs, keep = () => true) {
  const out = Buffer.alloc(N * 4)
  let [left, top, right, bottom] = [W, H, -1, -1]
  for (let i = 0; i < N; i++) {
    const x = i % W
    const y = (i / W) | 0
    if (!alpha[i] || !keep(x, y)) continue
    const as = cls[i] === NAVY ? navyAs : sageAs
    out.set([...(as ?? color.subarray(i * 3, i * 3 + 3)), Math.round(alpha[i] * 255)], i * 4)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left, top, width: right - left + 1, height: bottom - top + 1 })
    .png()
    .toBuffer()
}

const outsideLetters = (x, y) =>
  y < LETTER_ROWS[0] || y > LETTER_ROWS[1] || !LETTER_COLUMNS.some(([from, to]) => x >= from && x <= to)

const logo = await render(null, null)
const logoLight = await render(LIGHT_INK, null)
const circle = await render(null, null, outsideLetters)
const circleWhite = await render([255, 255, 255], [255, 255, 255], outsideLetters)

// ---------- composing ----------

const meta = (png) => sharp(png).metadata()

/** `png` scaled to fit a `box`×`box` square (keeping its shape), centered on a `size` square. */
async function place(png, { size, box, background = CLEAR, height = size }) {
  const { width: w, height: h } = await meta(png)
  const scale = Math.min(box / w, box / h)
  const fitted = await sharp(png)
    .resize(Math.round(w * scale), Math.round(h * scale), { kernel: 'lanczos3' })
    .toBuffer()
  const f = await meta(fitted)
  return sharp({ create: { width: size, height, channels: 4, background } })
    .composite([{ input: fitted, left: Math.round((size - f.width) / 2), top: Math.round((height - f.height) / 2) }])
    .png()
    .toBuffer()
}

const roundedSquare = (size, radius, fill = '#fff') =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${fill}"/></svg>`)

/** The full logo centered on white, `share` of the width. */
const onWhite = (size, share) => place(logo, { size, box: Math.round(size * share), background: WHITE })

/** The circle on a white rounded square: the favicon. */
async function favicon(size) {
  const ring = await place(circle, { size, box: Math.round(size * 0.84) })
  return sharp(roundedSquare(size, size * 0.22))
    .composite([{ input: ring }])
    .png()
    .toBuffer()
}

/** An .ico holding PNGs (supported everywhere a favicon.ico still matters). */
function ico(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(images.length, 4)
  const entries = Buffer.alloc(16 * images.length)
  let offset = header.length + entries.length
  images.forEach(({ size, png }, n) => {
    const o = n * 16
    entries.writeUInt8(size >= 256 ? 0 : size, o)
    entries.writeUInt8(size >= 256 ? 0 : size, o + 1)
    entries.writeUInt16LE(1, o + 4) // color planes
    entries.writeUInt16LE(32, o + 6) // bits per pixel
    entries.writeUInt32LE(png.length, o + 8)
    entries.writeUInt32LE(offset, o + 12)
    offset += png.length
  })
  return Buffer.concat([header, entries, ...images.map((i) => i.png)])
}

async function save(path, data) {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), data)
  console.log(`  ${path}`)
}

const compact = (png) => sharp(png).png({ compressionLevel: 9, palette: true, effort: 10 }).toBuffer()

// ---------- outputs ----------

console.log(`navy ${navy}, sage ${sage}`)

console.log('In-app logo:')
await save('src/assets/brand/logo.png', await compact(logo))
await save('src/assets/brand/logo-light.png', await compact(logoLight))
const size = await meta(logo)
console.log(`  (${size.width}×${size.height}: Logo.tsx's width and height)`)

console.log('Web:')
await save('public/favicon.ico', ico(await Promise.all([16, 32, 48].map(async (s) => ({ size: s, png: await favicon(s) })))))
await save('public/favicon-96x96.png', await favicon(96))
await save('public/apple-touch-icon-180x180.png', await onWhite(180, 0.82))
for (const s of [64, 192, 512]) await save(`public/pwa-${s}x${s}.png`, await onWhite(s, 0.82))
// Maskable icons may be cut to a circle of radius 0.4; the logo reaches about 0.51 of its width from its center.
await save('public/maskable-icon-512x512.png', await onWhite(512, 0.7))

console.log('Native sources (then run pnpm native:icons):')
const icon = await onWhite(1024, 0.82)
await save('assets/icon-only.png', icon)
await save('assets/icon-background.png', await sharp({ create: { width: 1024, height: 1024, channels: 4, background: WHITE } }).png().toBuffer())
// ic_launcher.xml insets this layer by 16.7%, so the launcher's mask is this image's inscribed circle.
await save('assets/icon-foreground.png', await place(logo, { size: 1024, box: Math.round(1024 * 0.74) }))
// iOS fills the screen with this square (aspect fill), so a phone shows only a strip about 1260 px wide.
const splash = await place(logoLight, { size: 2732, box: 700, background: SPRUCE })
await save('assets/splash.png', splash)
await save('assets/splash-dark.png', splash)

console.log('Android notification icon:')
const densities = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 }
for (const [density, s] of Object.entries(densities)) {
  await save(`android/app/src/main/res/drawable-${density}/ic_stat_notify.png`, await place(circleWhite, { size: s, box: Math.round((s * 20) / 24) }))
}
await rm(at('android/app/src/main/res/drawable/ic_stat_notify.xml'), { force: true })

#!/usr/bin/env node
// Generates the iOS home-screen launch images in public/splash/ and prints the matching
// <link rel="apple-touch-startup-image"> tags for index.html.
//
// Why: a home-screen web app on iOS shows a white screen until first paint unless it declares a
// launch image for the exact device size. Apple's guidance is that a launch screen should look like
// the app's first frame rather than a logo, so each image is a solid fill in the app background
// color (tailwind `base`). The launch then reads as a seamless fade into the app instead of a white
// flash. Uses only node:zlib, so there is no image-library dependency to install.
//
// Run from app/: node scripts/generate-splash-screens.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const APP_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const OUT_DIR = join(APP_ROOT, 'public', 'splash')
const BACKGROUND = [0x1a, 0x16, 0x14] // #1A1614, tailwind `base`; keep in sync with the manifest

// Portrait CSS viewport (points) and device pixel ratio for each iPhone size class. The app's
// manifest locks portrait, so landscape variants are not needed.
const DEVICES = [
  { width: 440, height: 956, ratio: 3, models: 'iPhone 16 Pro Max, 17 Pro Max' },
  { width: 430, height: 932, ratio: 3, models: 'iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus' },
  { width: 428, height: 926, ratio: 3, models: 'iPhone 12 Pro Max, 13 Pro Max, 14 Plus' },
  { width: 420, height: 912, ratio: 3, models: 'iPhone Air' },
  { width: 414, height: 896, ratio: 3, models: 'iPhone XS Max, 11 Pro Max' },
  { width: 414, height: 896, ratio: 2, models: 'iPhone XR, 11' },
  { width: 414, height: 736, ratio: 3, models: 'iPhone 6s Plus, 7 Plus, 8 Plus' },
  { width: 402, height: 874, ratio: 3, models: 'iPhone 16 Pro, 17, 17 Pro' },
  { width: 393, height: 852, ratio: 3, models: 'iPhone 14 Pro, 15, 15 Pro, 16' },
  { width: 390, height: 844, ratio: 3, models: 'iPhone 12, 12 Pro, 13, 13 Pro, 14, 16e' },
  { width: 375, height: 812, ratio: 3, models: 'iPhone X, XS, 11 Pro, 12 mini, 13 mini' },
  { width: 375, height: 667, ratio: 2, models: 'iPhone 6s, 7, 8, SE (2nd/3rd gen)' },
  { width: 320, height: 568, ratio: 2, models: 'iPhone SE (1st gen)' },
]

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typeAndData))
  return Buffer.concat([length, typeAndData, crc])
}

function solidPng(width, height, [r, g, b]) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 2 // truecolor RGB
  const row = Buffer.alloc(1 + width * 3) // filter byte 0, then RGB triples
  for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3)
  const raw = Buffer.concat(Array.from({ length: height }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(OUT_DIR, { recursive: true })
const links = []
const written = new Set()
for (const { width, height, ratio, models } of DEVICES) {
  const pixelWidth = width * ratio
  const pixelHeight = height * ratio
  const fileName = `apple-splash-${pixelWidth}x${pixelHeight}.png`
  if (!written.has(fileName)) {
    writeFileSync(join(OUT_DIR, fileName), solidPng(pixelWidth, pixelHeight, BACKGROUND))
    written.add(fileName)
  }
  links.push(
    `    <!-- ${models} -->\n` +
      `    <link rel="apple-touch-startup-image" href="/splash/${fileName}" media="(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)" />`,
  )
}
console.log(`wrote ${written.size} launch images to public/splash/\n`)
console.log(links.join('\n'))

/**
 * Builds Pioneer's flat app icons from the B6 app-icon layers in
 * docs/design/system/assets/app-icon, in their default appearance: a neutral graphite tile, the
 * double rule in ink at 70 %, summit and flag in Gletscherblau. Colours come from tokens.json.
 *
 * The macOS icon is the same tile on Apple's icon grid: an 824 px rounded square centred on a
 * transparent 1024 canvas. It needs iconutil, so it is only built on macOS.
 *
 * Usage: npm run build:icon
 *
 * Outputs:
 *   resources/icon.png  1024 × 1024, the window icon on Linux
 *   build/icon.png      1024 × 1024, for electron-builder's Linux targets
 *   build/icon.ico      16–256 px, for electron-builder's Windows targets
 *   build/icon.icns     16–1024 px at @1x and @2x, for electron-builder's macOS targets
 */

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const layers = join(root, 'docs/design/system/assets/app-icon')
const tokens = JSON.parse(readFileSync(join(root, 'docs/design/system/tokens.json'), 'utf8'))
const color = (name) => tokens.color.tokens.find((token) => token.name === name).value.dark

// The layers are drawn in white on a 1024 canvas; their shapes are reused with the real fills.
const shapes = (file) =>
  readFileSync(join(layers, file), 'utf8')
    .replace(/^<svg[^>]*>|<\/svg>\s*$/g, '')
    .replaceAll('#ffffff', 'currentColor')

// Background gradient from the AppIcon spec (docs/design/system/components/AppIcon).
const tile = `<rect width="1024" height="1024" rx="228" fill="url(#ground)"/>
  <g color="${color('ink')}" opacity="0.7">${shapes('pioneer-icon-layer1-rule.svg')}</g>
  <g color="${color('signal')}">${shapes('pioneer-icon-layer2-summit.svg')}</g>
  <g color="${color('signal')}">${shapes('pioneer-icon-layer3-flag.svg')}</g>`

const canvas = (
  content
) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#262626"/>
      <stop offset="1" stop-color="#0f0f0f"/>
    </linearGradient>
  </defs>
  ${content}
</svg>`

const svg = canvas(tile)
// macOS grid: the tile is 824 of 1024 px with 100 px of transparent margin on every side.
const macSvg = canvas(`<g transform="translate(100 100) scale(${824 / 1024})">${tile}</g>`)

const render = (source) => (size) => sharp(Buffer.from(source)).resize(size, size).png().toBuffer()
const png = render(svg)

const full = await png(1024)
writeFileSync(join(root, 'resources/icon.png'), full)
writeFileSync(join(root, 'build/icon.png'), full)
console.log('✓ resources/icon.png, build/icon.png')

// An .ico is a directory of PNG images; Windows picks the size it needs.
const icoSizes = [16, 24, 32, 48, 64, 128, 256]
const images = await Promise.all(icoSizes.map(png))
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(images.length, 4)
let offset = 6 + 16 * images.length
const entries = images.map((image, index) => {
  const size = icoSizes[index]
  const entry = Buffer.alloc(16)
  entry.writeUInt8(size === 256 ? 0 : size, 0)
  entry.writeUInt8(size === 256 ? 0 : size, 1)
  entry.writeUInt16LE(1, 4)
  entry.writeUInt16LE(32, 6)
  entry.writeUInt32LE(image.length, 8)
  entry.writeUInt32LE(offset, 12)
  offset += image.length
  return entry
})
writeFileSync(join(root, 'build/icon.ico'), Buffer.concat([header, ...entries, ...images]))
console.log(`✓ build/icon.ico (${icoSizes.join(', ')} px)`)

// An .icns comes from an iconset folder of fixed names; iconutil packs it.
if (process.platform === 'darwin') {
  const macPng = render(macSvg)
  const iconset = join(mkdtempSync(join(tmpdir(), 'pioneer-icon-')), 'icon.iconset')
  mkdirSync(iconset)
  for (const size of [16, 32, 128, 256, 512]) {
    writeFileSync(join(iconset, `icon_${size}x${size}.png`), await macPng(size))
    writeFileSync(join(iconset, `icon_${size}x${size}@2x.png`), await macPng(size * 2))
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', join(root, 'build/icon.icns')])
  rmSync(dirname(iconset), { recursive: true })
  console.log('✓ build/icon.icns (16–1024 px)')
} else {
  console.log('– build/icon.icns skipped: iconutil needs macOS')
}

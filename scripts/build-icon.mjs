/**
 * Builds Pioneer's app icons from the B6 app-icon layers in docs/design/system/assets/app-icon:
 * a Gletscherblau ground with a frosted white summit and flag in front of a translucent ridge.
 *
 * build/icon.icon is an Icon Composer document assembled from those layers. electron-builder
 * compiles it with Xcode's actool: macOS 26 and later render it as Liquid Glass, older macOS gets
 * the icns actool derives from it. Every other icon is a render of its Default appearance made by
 * Icon Composer's ictool, so this script needs a Mac with Xcode 26 or later. Its outputs are
 * committed; CI does not run it.
 *
 * Usage: npm run build:icon
 *
 * Outputs:
 *   build/icon.icon     Icon Composer document, the macOS icon from macOS 26 on
 *   build/icon.icns     16–1024 px at @1x and @2x on Apple's icon grid, a stand-alone fallback
 *   build/icon.png      1024 × 1024, for electron-builder's Linux targets
 *   resources/icon.png  1024 × 1024, the window icon on Linux
 *   build/icon.ico      16–256 px, for electron-builder's Windows targets
 */

import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const layers = join(root, 'docs/design/system/assets/app-icon')
const tokens = JSON.parse(readFileSync(join(root, 'docs/design/system/tokens.json'), 'utf8'))
const color = (name) => tokens.color.tokens.find((token) => token.name === name).value.dark

// Icon Composer colours are sRGB floats. The ground runs from signal lifted towards white at the
// top to signal deepened towards black at the bottom.
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const mix = (from, to, amount) => from.map((c, i) => c + (to[i] - c) * amount)
const srgb = (channels) => `srgb:${channels.map((c) => c.toFixed(5)).join(',')},1.00000`
const signal = rgb(color('signal'))
const white = { solid: srgb([1, 1, 1]) }

// Groups run front to back. The summit and its flag are one outline, so the pole meets the peak
// without a glass seam; the ridge sits behind at half opacity and stops at the summit's flank.
const document = {
  fill: {
    'linear-gradient': [srgb(mix(signal, [1, 1, 1], 0.18)), srgb(mix(signal, [0, 0, 0], 0.18))]
  },
  groups: [
    {
      layers: [{ 'image-name': 'summit.svg', name: 'summit', fill: white, glass: true }],
      shadow: { kind: 'neutral', opacity: 0.5 },
      translucency: { enabled: true, value: 0.3 }
    },
    {
      layers: [
        { 'image-name': 'ridge.svg', name: 'ridge', fill: white, opacity: 0.5, glass: true }
      ],
      shadow: { kind: 'neutral', opacity: 0.5 },
      translucency: { enabled: true, value: 0.5 }
    }
  ],
  'supported-platforms': { squares: ['macOS'] }
}

const iconDocument = join(root, 'build/icon.icon')
rmSync(iconDocument, { recursive: true, force: true })
mkdirSync(join(iconDocument, 'Assets'), { recursive: true })
for (const [name, file] of [
  ['ridge', 'pioneer-icon-layer1-ridge.svg'],
  ['summit', 'pioneer-icon-layer2-summit.svg']
]) {
  copyFileSync(join(layers, file), join(iconDocument, 'Assets', `${name}.svg`))
}
writeFileSync(join(iconDocument, 'icon.json'), JSON.stringify(document, null, 2) + '\n')
console.log('✓ build/icon.icon')

// ictool ships inside Icon Composer, which ships inside Xcode.
const ictool = (() => {
  if (process.platform !== 'darwin') return null
  try {
    const developer = execFileSync('xcode-select', ['-p'], { encoding: 'utf8' }).trim()
    const path = join(developer, '../Applications/Icon Composer.app/Contents/Executables/ictool')
    return existsSync(path) ? path : null
  } catch {
    return null
  }
})()
if (!ictool) {
  console.error('✗ The other icons need Icon Composer’s ictool: run this on a Mac with Xcode 26+.')
  process.exit(1)
}

const scratch = mkdtempSync(join(tmpdir(), 'pioneer-icon-'))
const render = (size) => {
  const file = join(scratch, `${size}.png`)
  execFileSync(ictool, [
    iconDocument,
    '--export-image',
    '--output-file',
    file,
    '--platform',
    'macOS',
    '--rendition',
    'Default',
    '--width',
    String(size),
    '--height',
    String(size),
    '--scale',
    '1'
  ])
  return readFileSync(file)
}

const full = render(1024)
writeFileSync(join(root, 'resources/icon.png'), full)
writeFileSync(join(root, 'build/icon.png'), full)
console.log('✓ resources/icon.png, build/icon.png')

// An .ico is a directory of PNG images; Windows picks the size it needs.
const icoSizes = [16, 24, 32, 48, 64, 128, 256]
const images = icoSizes.map(render)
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

// An icns is drawn as is, so it carries Apple's icon grid: the tile at 824 of 1024 px, centred on
// a transparent canvas. iconutil packs the iconset folder.
const onGrid = async (size) => {
  const tile = Math.round((size * 824) / 1024)
  const before = Math.floor((size - tile) / 2)
  const after = size - tile - before
  const transparent = { r: 0, g: 0, b: 0, alpha: 0 }
  return sharp(render(tile))
    .extend({ top: before, bottom: after, left: before, right: after, background: transparent })
    .png()
    .toBuffer()
}
const iconset = join(scratch, 'icon.iconset')
mkdirSync(iconset)
for (const size of [16, 32, 128, 256, 512]) {
  writeFileSync(join(iconset, `icon_${size}x${size}.png`), await onGrid(size))
  writeFileSync(join(iconset, `icon_${size}x${size}@2x.png`), await onGrid(size * 2))
}
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', join(root, 'build/icon.icns')])
rmSync(scratch, { recursive: true })
console.log('✓ build/icon.icns (16–1024 px)')

/**
 * Generates all icon formats for Pioneer from resources/icon.svg.
 *
 * Prerequisites: npm install -D sharp
 * Usage:        npm run build:icon
 *
 * Outputs:
 *   resources/icon.png      — 1024×1024, used by Electron (Linux + fallback)
 *   build/icon.iconset/     — macOS iconset directory
 *   build/icon.icns         — macOS app icon (requires macOS + iconutil)
 */

import { readFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const svg = readFileSync(join(root, 'resources', 'icon.svg'))

const { default: sharp } = await import('sharp')

// ── 1. resources/icon.png (1024×1024) ───────────────────────────
await sharp(svg)
  .resize(1024, 1024)
  .png()
  .toFile(join(root, 'resources', 'icon.png'))
console.log('✓ resources/icon.png')

// ── 2. macOS iconset ─────────────────────────────────────────────
const iconsetDir = join(root, 'build', 'icon.iconset')
mkdirSync(iconsetDir, { recursive: true })

const sizes = [16, 32, 128, 256, 512]
for (const size of sizes) {
  await sharp(svg)
    .resize(size, size)
    .png()
    .toFile(join(iconsetDir, `icon_${size}x${size}.png`))
  await sharp(svg)
    .resize(size * 2, size * 2)
    .png()
    .toFile(join(iconsetDir, `icon_${size}x${size}@2x.png`))
}
console.log('✓ build/icon.iconset/ (10 sizes)')

// ── 3. build/icon.icns (macOS only) ──────────────────────────────
if (process.platform === 'darwin') {
  execSync(`iconutil -c icns "${iconsetDir}" -o "${join(root, 'build', 'icon.icns')}"`)
  console.log('✓ build/icon.icns')
} else {
  console.log('⚠  Skipped icon.icns (macOS only — run on Mac to generate)')
}

console.log('\nIcon generation complete. Run `npm run dev` to see changes.')

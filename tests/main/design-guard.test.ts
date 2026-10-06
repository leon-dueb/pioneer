import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { test } from './cases'

// The design system's hard rules (docs/design/system/README.md), checked over the renderer
// so an off-system value fails the suite instead of slipping into a view.
const rendererRoot = join(process.cwd(), 'src/renderer/src')

const rules: { name: string; pattern: RegExp }[] = [
  { name: 'hex colour', pattern: /#[0-9a-fA-F]{3,8}\b(?![\w-]*\()/ },
  { name: 'rgb/hsl colour', pattern: /\b(?:rgba?|hsla?)\(/ },
  {
    name: 'Tailwind palette colour',
    pattern:
      /\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|accent)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/
  },
  {
    name: 'retired token',
    pattern:
      /var\(--(?:bg|text-(?:primary|secondary|muted|inverted)|border(?:-subtle|-strong)?|accent[\w-]*|success[\w-]*|danger[\w-]*|warning[\w-]*|info[\w-]*|dashboard[\w-]*|input-[\w-]+|sidebar-active[\w-]*|z-[\w-]+)\)|\b(?:text-text-|bg-bg\b|bg-bg-|border-border\b|border-border-)/
  },
  { name: 'uppercase', pattern: /\buppercase\b|text-transform:\s*uppercase/ },
  { name: 'letter-spacing utility', pattern: /\btracking-(?:tight|wide|wider|widest|tighter)\b/ },
  { name: 'non-token radius', pattern: /\brounded(?:-[trblse]{1,2})?-(?:lg|xl|2xl|3xl)\b/ }
]

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(vue|ts|css)$/.test(entry) ? [path] : []
  })
}

for (const rule of rules) {
  test(`design guard: no ${rule.name} in the renderer`, () => {
    const hits = sourceFiles(rendererRoot).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => rule.pattern.test(line))
        .map(({ index }) => `${relative(process.cwd(), file)}:${index + 1}`)
    )
    assert.deepEqual(hits, [], `${rule.name} found at:\n${hits.join('\n')}`)
  })
}

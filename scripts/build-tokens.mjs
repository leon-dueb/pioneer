// Generates docs/design/system/tokens.css from tokens.json, the single source for every
// colour, size, type style, duration and layer in Pioneer. Run `npm run build:tokens`.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const dir = join(root, 'docs/design/system')
const tokens = JSON.parse(readFileSync(join(dir, 'tokens.json'), 'utf8'))

const ref = (value) => value.replace(/^\{(.+)\}$/, 'var(--$1)')
const decl = (name, value) => `  --${name}: ${value};`
const block = (selector, lines) => `${selector} {\n${lines.join('\n')}\n}`

function themeLines(theme) {
  const lines = tokens.color.tokens.map((t) => decl(t.name, ref(t.value[theme])))
  for (const t of tokens.shadow.tokens) lines.push(decl(t.name, t.value[theme]))
  return lines
}

const typeLines = tokens.type.groups.flatMap((group) =>
  group.styles.flatMap((s) => [
    decl(`type-${s.name}-size`, s.fontSize),
    decl(`type-${s.name}-line`, s.lineHeight),
    decl(`type-${s.name}-weight`, String(s.fontWeight)),
    decl(`type-${s.name}-tracking`, s.letterSpacing ?? '0em')
  ])
)

const shared = [
  ...tokens.spacing.tokens.map((t) => decl(t.name, t.value)),
  ...tokens.radius.tokens.map((t) => decl(t.name, t.value)),
  decl('font-sans', tokens.type.families.sans),
  decl('font-mono', tokens.type.families.mono),
  ...typeLines,
  ...tokens.type.tokens.map((t) => decl(t.name, t.value)),
  ...tokens.size.tokens.map((t) => decl(t.name, t.value)),
  ...tokens.motion.tokens.map((t) => decl(t.name, t.value)),
  ...tokens.layer.tokens.map((t) => decl(t.name, t.value))
]

const css = [
  '/* Generated from tokens.json by scripts/build-tokens.mjs. Do not edit by hand. */',
  block(":root,\n[data-theme='dark']", themeLines('dark')),
  block("[data-theme='light']", themeLines('light')),
  block(':root', shared)
].join('\n')

writeFileSync(join(dir, 'tokens.css'), `${css}\n`)

# App icon

Three layers of the B6 Gipfelbuch mark. Each is a 1024 × 1024 SVG on a transparent canvas, all aligned to the same position, drawn in flat white so the fill can be set where they are used.

- `pioneer-icon-layer1-rule.svg`: the double rule (back layer).
- `pioneer-icon-layer2-summit.svg`: the summit (middle layer).
- `pioneer-icon-layer3-flag.svg`: the flag (front layer).

`npm run build:icon` (`scripts/build-icon.mjs`) renders them onto a neutral graphite gradient (`#262626` → `#0f0f0f`), rule fill `ink` at 70 % opacity, summit and flag fill `signal` (colours from `tokens.json`), and writes every app icon: `build/icon.png` and `resources/icon.png` for Linux, `build/icon.ico` for Windows, and on macOS `build/icon.icns`, the same tile at 824 of 1024 px with a transparent margin, as Apple's icon grid asks.

For a Liquid Glass icon (macOS 26), the same layers go into Icon Composer: same background and fills, glass on for the summit and flag, the rule flat, no baked gradients, shadows or highlights.

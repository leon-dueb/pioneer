# Pioneer

Local-first accounting app for Swiss sole proprietorships. Electron + Vue.js + SQLite.

## Quick Reference

- **Stack:** electron-vite, Vue 3, Tailwind v4 on the design tokens (docs/design/system), reka-ui, better-sqlite3, electron-store
- **DB Schema:** `docs/DB_SCHEMA.sql`
- **Full Spec:** `docs/SPEC.md` (includes Formular 14 tax logic)
- **Architecture:** `docs/ARCHITECTURE.md`
- **Design system:** `docs/design/system/README.md` (tokens, components, motion, voice)
- **Domain Context:** `docs/CONTEXT.md`
- **Releases:** `docs/RELEASE_RUNBOOK.md`
- **Contributing:** `CONTRIBUTING.md`

## Commands

```bash
npm run dev          # Start dev (electron-vite)
npm run build        # Production build
npm run lint         # ESLint + Prettier
npm run typecheck    # vue-tsc
npm test             # main-process and pure-logic tests (needs a display: xvfb-run -a npm test)
npm run build:tokens # regenerate docs/design/system/tokens.css from tokens.json
npm run build:icon   # regenerate the app icons (Windows, Linux, macOS icns on a Mac) from the B6 layers
```

## Code Conventions

- TypeScript strict mode everywhere
- Vue 3 Composition API with `<script setup lang="ts">`
- IPC handlers in `src/main/ipc/`, one file per domain
- Preload exposes typed API via contextBridge — never use `remote`
- All DB queries: `WHERE deleted_at IS NULL`
- All money calculations: `ROUND(..., 2)`
- Swiss German: use "ss" not "ß" in all user-facing strings
- `PRAGMA foreign_keys = ON` on every DB connection

## UI Conventions

- Every colour, size, radius and duration comes from a token utility or `var(--token)`; no hex in
  components (the design-guard test enforces it). Light and dark are both supported.
- One blue (`variant="signal"`) button per screen. Status colours are never blue; expenses are never red.
- No uppercase. Amounts via `lib/formatters.ts` (`CHF 12’480.50`, true minus), tabular numerals.
- Lists use PageShell `fill` + LedgerLayout/ListToolbar/LedgerTable/Inspector; documents get a
  full-page editor, small records a Sheet, dialogs only for confirmations and payments.
- Soft deletes don't confirm; they show an undo toast (`useSoftDelete`).
- Motion only after a user action, never on load; respect reduced motion (`useReducedMotion`).
- PDFs stay black on white; the QR-bill payment part is never styled.

## Git

- Conventional commit prefixes: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`
- Keep commits focused — one concern each
- Linear history on main

## What NOT to do

- Never import from `electron` in renderer code
- Never use REAL arithmetic without ROUND for money
- Never mix PDFKit (invoices) with printToPDF (reports)
- Never hardcode year — always derive from active_year or date filters
- Never query across year boundaries for receivables — use year_end_snapshots

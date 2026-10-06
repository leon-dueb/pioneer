# Pioneer

Local-first accounting app for Swiss sole proprietorships. Electron + Vue.js + SQLite.

## Quick Reference

- **Stack:** electron-vite, Vue 3, Tailwind v4 on the design tokens (docs/design/system), reka-ui, better-sqlite3, electron-store
- **DB Schema:** `docs/DB_SCHEMA.sql`
- **Full Spec:** `docs/SPEC.md` (includes Formular 14 tax logic)
- **Architecture:** `docs/ARCHITECTURE.md`
- **Domain Context:** `docs/CONTEXT.md`
- **Releases:** `docs/RELEASE_RUNBOOK.md`
- **Contributing:** `CONTRIBUTING.md`

## Commands

```bash
npm run dev          # Start dev (electron-vite)
npm run build        # Production build
npm run lint         # ESLint + Prettier
npm run typecheck    # vue-tsc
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

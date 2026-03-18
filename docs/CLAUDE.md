# Pioneer

Local macOS accounting app for a Swiss sole proprietorship. Electron + Vue.js + SQLite.

## Quick Reference

- **Stack:** electron-vite, Vue 3, Tailwind v4, shadcn/vue, better-sqlite3, electron-store
- **DB Schema:** `docs/DB_SCHEMA.sql`
- **Full Spec:** `docs/SPEC.md`
- **Task List:** `docs/TASKS.md`
- **Tax Logic:** `docs/FORMULAR14.md`
- **Architecture:** `docs/ARCHITECTURE.md`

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

- One commit per task (see `docs/TASKS.md`)
- Commit message format: `T{XX}: {short description}`
- Linear history on main, no branches

## What NOT to do

- Never import from `electron` in renderer code
- Never use REAL arithmetic without ROUND for money
- Never mix PDFKit (invoices) with printToPDF (reports)
- Never hardcode year — always derive from active_year or date filters
- Never query across year boundaries for receivables — use year_end_snapshots

# Pioneer — Project Context

Pioneer is a local-first accounting app for Swiss sole proprietorships (Einzelunternehmen). It runs on macOS and Windows, stores all data in a user-visible folder, and produces the documents required for the annual tax return.

Tax output was developed and verified against **Canton Thurgau's** requirements. The federal parts (Formular 14, AHV, depreciation rules) apply nationwide, but cantonal forms and filing details vary — verify against your own canton's requirements before filing.

## What it does

- Track income & expenses (cash-basis / Ist-Methode)
- Generate Swiss QR-Code invoices (SPS v2.3, reference type NON)
- Manage assets with linear depreciation
- Produce the annual tax filing: Formular 14 Sektion B + all required attachments
- OCR receipts via Google Gemini
- Export everything to Excel

## What it does NOT do

- VAT / MwSt — intended for businesses below the CHF 100,000 statutory registration threshold
- Double-entry bookkeeping
- Quotes / offers
- Multi-user / cloud sync

## Tech Stack

| Layer       | Choice                       |
| ----------- | ---------------------------- |
| Shell       | Electron (electron-vite)     |
| Frontend    | Vue.js 3 + Vite              |
| Styling     | Tailwind CSS v4 + shadcn/vue |
| Database    | SQLite via better-sqlite3    |
| Config      | electron-store (JSON files)  |
| QR Invoice  | swissqrbill v4 + PDFKit      |
| OCR         | Google Gemini 2.5 Flash      |
| PDF Reports | Electron printToPDF()        |
| Excel       | SheetJS (xlsx)               |

## Key Architecture Rules

1. **Renderer never touches DB or filesystem directly.** All data flows through IPC (ipcRenderer.invoke → ipcMain.handle).
2. **Two PDF pipelines, never mixed.** QR invoices via PDFKit/swissqrbill. Tax reports via printToPDF().
3. **Soft Delete everywhere.** All tables have `deleted_at`. Every query filters `WHERE deleted_at IS NULL`.
4. **Amounts are always CHF.** Foreign currency receipts are converted manually. DB stores only CHF.
5. **business_use_percent** is applied at query time via `ROUND(amount * bup / 100.0, 2)`. The raw amount is always the full price.
6. **Year-end data is snapshotted.** The `year_end_snapshots` table freezes financial values at finalization time. No live queries across year boundaries.

## Project Structure

```
pioneer/
├── src/
│   ├── main/              ← Electron Main Process (Node.js)
│   │   ├── index.ts       ← App lifecycle, IPC registration
│   │   ├── db.ts          ← SQLite init, migrations, PRAGMA
│   │   ├── stores.ts      ← electron-store setup
│   │   └── ipc/           ← IPC handlers grouped by domain
│   ├── preload/           ← contextBridge API
│   │   └── index.ts
│   └── renderer/          ← Vue.js app
│       └── src/
│           ├── App.vue
│           ├── views/     ← One view per sidebar item
│           ├── components/
│           └── composables/
├── docs/                  ← Specs, schema, tasks (AI reference)
├── .claude/               ← Claude Code skills & commands
└── .github/               ← Copilot instructions
```

## Database: 6 Tables

`customers` → `invoices` → `invoice_items` (1:N:N)
`transactions` (standalone, optional FK to invoices)
`assets` (standalone, optional FK to transactions)
`year_end_snapshots` (one row per finalized year)

Full schema: `docs/DB_SCHEMA.sql`

## Tax Filing Output

For sole proprietorships with simplified bookkeeping, the following are produced (verified against Canton Thurgau's requirements):

1. **Formular 14 Sektion B** — filled in manually (app shows values to copy)
2. **Income & expense listing** — PDF attachment
3. **Asset schedule** — depreciation table, PDF attachment
4. **Net worth statement** — bank + receivables + assets - payables
5. **Private account** — deposits into / withdrawals from business

All amounts on Formular 14 are rounded to whole CHF. Detail attachments keep Rappen.

## References

- Full specification: `docs/SPEC.md` (includes Formular 14 tax logic)
- Database schema: `docs/DB_SCHEMA.sql`
- Architecture: `docs/ARCHITECTURE.md`
- Contributing: `CONTRIBUTING.md`
- Architecture details: `docs/ARCHITECTURE.md`

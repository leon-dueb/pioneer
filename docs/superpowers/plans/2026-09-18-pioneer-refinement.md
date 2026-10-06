# Pioneer Refinement Implementation Plan

> **For Claude and other agentic workers:** Execute task-by-task using the [Claude handoff](../../CLAUDE-HANDOFF.md). Leon accepted the written planning direction and requested this documentation commit; application implementation happens in the subsequent Claude session. Checkboxes describe outstanding work. Use equivalent planning, testing and review practices if the named Superpowers skills are unavailable; no Codex-specific tooling is required.

**Goal:** Make Leon's low-volume invoice, PDF, income and expense workflow quick, reversible and financially consistent in a neutral macOS-style dark interface.

**Architecture:** Keep the current Electron/Vue/SQLite structure and local folder layout. Extract small main-process services for atomic domain operations and typed reporting; shared UI components and one editor per workflow consume those services. Repair storage and migration defects before changing financial data semantics.

**Tech Stack:** Electron 39, Vue 3, TypeScript, Tailwind v4, better-sqlite3, electron-store, PDFKit/swissqrbill and Electron printToPDF; Node.js >=24.

**Spec:** [Product and design specification](../specs/2026-09-18-pioneer-refinement-design.md). Read together with [audit](../../AUDIT-2026-09-18.md) and `docs/CLAUDE.md`.

## Global constraints

- The written scope is accepted for handoff. Start application changes when Leon invokes the implementation handoff; obtain visual approval of the reference screens before propagating the new UI. No release, push or deployment without that specific authorisation.
- No live-bookkeeping tests, automatic email/chat sending, bank sync, partial-payment system, VAT subsystem, server or framework rewrite.
- Preserve `.app/accounting.db` and visible year folders/PDFs. Use synthetic fixtures or explicitly authorised copies for migration testing.
- Main process owns validation, money arithmetic, DB/filesystem access and business transitions. Never import Electron in the renderer.
- TypeScript strict; Vue Composition API; one IPC module per domain; typed contextBridge.
- Swiss German UI, `ss` spelling, consistent action names. No raw provider errors, DB messages or stack traces in primary user flows.
- All ordinary entity queries filter `deleted_at IS NULL`; only explicit trash/history queries inspect deleted records.
- SQLite connections enable foreign keys. Round persisted money to two decimals; integer Rappen in aggregation. Never use unrounded REAL totals.
- Derive year from explicit report/date context. Prior-year closed receivables come from snapshots; do not query today's status as a historical truth.
- PDFKit/swissqrbill generates invoices; printToPDF generates annual reports. Do not mix the pipelines.
- Keep time tracking, projects, assets and templates usable, with secondary navigation. Do not expand those products.
- Neutral equal-channel dark backgrounds, system font, violet accent proposal, saved theme preference preserved.
- Native macOS copy/paste must copy the actual current PDF file. Copying only a path is a failed acceptance check.

## Delivery strategy and delegation

The first usable milestone is storage/status repair plus a coherent invoice/import/PDF/payment workflow. Expense, restoration and reporting are required before the overall redesign is complete. Keep one integrated app throughout; do not run a migration in the user's installation mid-development.

Use the strongest available Claude lead for design decisions, contract/migration review and final integration. Use capable smaller Claude workers for bounded domain and UI tasks; reserve the smallest models for mechanical copy/token propagation after the reference screens are accepted. Choose models actually available in the implementation environment. If subagents are unavailable, the lead executes the same tasks sequentially. These are future assignments, not agents started by this document.

One worker owns schema, shared types and preload edits. Other workers return requested contract changes to that owner rather than editing shared files simultaneously. Maximum three workers alongside the lead; use fewer when dependencies are sequential. Do not delegate financial definitions or visual direction independently to each worker.

| Wave | Work                                                                     | Dependency / gate                                                |
| ---- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| 0    | Task 0: environment recovery and synthetic preview                       | Reproducible native run                                          |
| 1    | Task 1: durability; lead prepares Task 8 reference designs               | Independent work; no live data                                   |
| 2    | Task 2: shared contracts/migration                                       | Lead review before consumers start                               |
| 3    | Task 3: files/PDF copy; Task 4: invoice service; Task 5: expenses/assets | Disjoint service files; contract owner serialises bridge changes |
| 4    | Task 6: recovery; Task 7: reports                                        | Depend on consistent domain services                             |
| 5    | Tasks 9 and 10 UI, after Task 8 shared shell/components                  | Reference design approved; no shared-file collisions             |
| 6    | Task 11 secondary views/year-end/settings; Task 12 integration           | Completed services, regression evidence and native QA            |

For every task: read its dependencies and the spec; write the named behavioural tests first; verify failure; implement; run focused tests; inspect the diff; lead reviews correctness and scope. Commit only completed, verified task changes when execution is authorised and git permissions allow it. Do not commit failing fixtures as a completed deliverable. Do not claim a pending build passed.

## File ownership and test conventions

Keep existing IPC files as thin adapters. New services live in `src/main/services/`; new shared request/response contracts live in `src/shared/contracts.ts` alongside existing entity types. Do not turn `db.ts` into a general domain service.

Create `tests/main/runner.ts`, `tests/main/cases.ts`, `tests/main/fixtures.ts` and `scripts/test-main.mjs` in Task 0. Use `node:assert/strict` and a small sequential case registry executed in Electron's main process so the actual installed better-sqlite3 native binary is exercised. Bundle the runner with esbuild, externalising Electron/native/runtime packages; make the already installed `esbuild@0.25.12` an explicit dev dependency if using it in the script. No additional test framework is required.

`test(name, asyncFunction)` registers a case; `runCases(filter?: string): Promise<number>` runs matching cases and returns the failed count. Runner waits for Electron readiness, runs cases, then calls `app.exit(failed ? 1 : 0)`. Each fixture creates a unique temporary folder/database, closes handles in `finally`, and never loads the normal bootstrap store. `scripts/test-main.mjs` forwards `--filter`, propagates child exit status and sets no production folder. Build artifacts go under ignored `.test-out/`. Linux CI runs `xvfb-run -a npm test`; macOS runs `npm test`.

Define `withBooks(fn)` in fixtures: it migrates a new temporary database, passes `{db, folder, company}` to the callback, provides minimal company/customer fixtures and awaits cleanup in `finally`. Services under test receive DB/folder/settings explicitly; they never obtain a real folder through the bootstrap store. `seedInvoice(db, overrides)` creates one generated sent CHF 100 invoice and its line by default; `seedTransaction(db, overrides)` creates one paid CHF 25 expense by default. These fixture builders return the inserted typed entity. No randomly generated financial amounts.

Example test form used below:

```ts
import assert from 'node:assert/strict'
import { test } from './cases'
import { withBooks, seedInvoice } from './fixtures'

test('paid invoice cannot be changed through generic update', async () => {
  await withBooks(async ({ db }) => {
    const invoice = seedInvoice(db, { status: 'paid' })
    assert.throws(() => updateInvoiceMetadata(db, invoice.id, { total: 200 }))
    assert.equal(db.prepare('SELECT total FROM invoices WHERE id = ?').get(invoice.id).total, 100)
  })
})
```

The service named in this example is defined in Task 4; the test is not expected to run before that task.

## Task 0 — Recover a reproducible development and verification environment

**Owner:** implementation worker; lead reviews environment changes. **Depends on:** Leon invoking the implementation handoff.

**Files:** create the runner/fixtures/scripts listed above, `tests/main/storage.test.ts`, `scripts/dev-audit.mjs`; modify `package.json`, `package-lock.json`, `.gitignore`, `.github/workflows/ci.yml`, and `src/main/index.ts` only for a guarded development profile if required.

- [ ] Diagnose the prior stalled build/typecheck/lint and Electron exit 134 from logs and native module compatibility. Check installed Node/Electron versions and dependency availability before proposing an upgrade. Do not reinstall every dependency as the first response.
- [ ] Add a development-only isolated profile: a script supplies a temporary user-data path and synthetic books before importing app/store modules. Production ignores development fixture flags. Prove the ordinary bootstrap path was never accessed.
- [ ] Implement the test registry and runner. First test opens a temp SQLite DB, runs `SELECT 1`, closes it and exits 0; intentionally failing one assertion must exit nonzero.
- [ ] Run `npm run typecheck`, `npm run build`, `npm test`; run uncached lint once and record the baseline. Existing unrelated formatting debt is recorded separately, not swept into the redesign.
- [ ] Open synthetic books in native Electron at 1200×800. Record screenshot evidence and runtime errors. Stop dependent visual work if no reliable preview exists.

**Acceptance:** fresh checkout instructions produce a usable isolated app and deterministic pass/fail test process. No real records or secrets are needed. Do not mark native verification complete based on a browser-only mock.

## Task 1 — Preserve journals, recover safely and fix fresh setup

**Files:** modify `src/main/db.ts`, `src/main/index.ts`, `src/main/ipc/settings.ts`, `src/main/lib/startup-maintenance.ts`; create `src/main/migrations.ts`, `tests/main/storage.test.ts`, `tests/main/migrations.test.ts`.

**Interfaces:** `initDB(folder: string): Promise<void>` opens, backs up if upgrading, migrates and exposes the existing `getDB()`. Export `migrateDatabase(db): void` from migrations for isolated testing. All call sites await initialisation before serving IPC. `closeDB()` remains synchronous.

- [ ] Add a failing fresh-DB test using the actual initial schema, plus upgrade fixtures for versions 1–8. Include interrupted initial schema with tables created but user_version still 0.
- [ ] Move the premature time-entry index into the migration after table creation. Run each migration and its user_version increment in one transaction; make partial legacy startup recoverable without overwriting rows.
- [ ] Remove startup deletion of `-wal`/`-shm`. Open through SQLite and preserve crash-recovery state. Retain supported WAL behaviour for the local folder; do not equate a local Synology-sync directory with a network mount or promise concurrent use.
- [ ] Use SQLite's backup API for pre-migration backups after recovery and before schema writes; await completion. Keep backups under `.app/backups`, with manifest of schema version and matching settings/history files required by later migrations. Acquire a single-instance app lock before any store/DB mutation.
- [ ] Crash-recovery test uses a child fixture process that commits a row without checkpointing, then exits abruptly. Reopening through `initDB` must retain the row. Test failure preserves original files and gives a recoverable startup error.
- [ ] Run `npm test -- --filter storage` and `npm test -- --filter migrations`; verify foreign-key/integrity checks and backup restore on temp data.

```ts
test('fresh books migrate successfully', async () => {
  await withBooks(async ({ db }) => {
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
    assert.equal(
      db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='time_entries'").get().n,
      1
    )
    assert.deepEqual(db.pragma('foreign_key_check'), [])
  })
})
```

**Acceptance:** a crash cannot be “repaired” by deleting journal content; fresh setup and historical upgrades work. Failure does not replace a database or reset its folder automatically.

## Task 2 — Define contracts and migrate only the data needed

**Owner:** one shared-contract worker, sequential. **Files:** `src/shared/types.ts`, new `src/shared/contracts.ts`, `src/main/migrations.ts`, `src/main/db.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`, `docs/DB_SCHEMA.sql`, `tests/main/migrations.test.ts`.

Proposed next migration is schema 9 if HEAD still ends at 8; re-check before reserving it. Add these fields/tables without renumbering any existing record or moving a visible file:

| Table            | Additions / migration behaviour                                                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| invoices         | `source` generated/imported default generated; `external_number`; `file_sha256`; `content_revision` default 1; nullable `pdf_revision`; nullable `pdf_pending_path`; nullable `pdf_pending_revision` |
| transactions     | `document_date` backfilled from `date`; nullable `due_date`; `payment_date_inferred` default 0, set 1 for legacy paid/null records because their payment date is unknown                             |
| deletion_batches | UUID id, kind, entity_id, payload_json, created_at, restored_at; payload records exact affected IDs and previous links, not all historical children                                                  |
| year_end_reports | year, revision, payload_json, created_at, superseded_at; unique year/revision and one active frozen report per year                                                                                  |

Retain the existing status CHECK values in storage to avoid a transaction-table rebuild. New expense writes use `paid` or `to_pay`; legacy `overdue` remains recognisable and is presented as an open legacy bill with unknown due date until edited. Null means paid for historical records; normalise it without inventing an actual new payment date. Stop writing unsupported `open` to the DB. Display overdue is derived when a due date exists.

Contract shapes to define once (ISO date strings validated in main; entity IDs positive integers):

```ts
type InvoiceSource = 'generated' | 'imported'
type AccountChoice = 'business' | 'private'
type PaymentInput = { date: string; account: AccountChoice; notes?: string }
type InvoiceLineInput = {
  id?: number
  description: string
  quantity: number
  unit: string | null
  unit_price: number
}
type SaveInvoiceInput = {
  id?: number
  expectedRevision?: number
  customer_id: number
  date: string
  due_date: string | null
  description: string
  notes: string | null
  project_id: string | null
  items: InvoiceLineInput[]
  timeEntryIds?: number[]
}
type PdfUpload = { name: string; base64: string }
type ImportIncomeInput = {
  customer_id: number
  date: string
  due_date: string | null
  amount: number
  description: string
  external_number: string | null
  pdf: PdfUpload
  payment: PaymentInput | null
  confirmedChf: boolean
}
type SaveExpenseInput = {
  id?: number
  document_date: string
  due_date: string | null
  amount: number
  description: string
  category_name: string
  business_use_percent: number
  project_id: string | null
  notes: string | null
  payment: PaymentInput | null
  receipt?: { name: string; base64: string }
  asset?: { name: string; useful_life_years: number }
}
type PdfResult = { relativePath: string; revision: number; dataUrl?: string }
type TrashKind = 'invoice' | 'transaction' | 'asset' | 'customer' | 'timeEntry' | 'template'
type TrashItem = {
  batchId: string
  kind: TrashKind
  entityId: string
  label: string
  deletedAt: string
}
type RestoreResult = { restored: true } | { restored: false; reason: string }
```

Keep service outputs as typed entities or explicit discriminated unions. For existing mismatches (customer create returning ID while bridge claims Customer; file actions returning `{error}` while bridge claims void), normalise the implementation and every consumer in one change. Do not scatter casts across screens. Failures throw translated domain errors except explicit expected outcomes such as restore conflict or duplicate import.

- [ ] Add migration fixtures for null/paid/to_pay/overdue, deleted rows, linked payments and existing finalised snapshots. Assert original dates/amounts/IDs and PDFs are unchanged.
- [ ] Add finite amount, valid calendar date, percentage, source and CHF validation at the service boundary. Require no QR address for imported income.
- [ ] Expose the new API signatures listed in Tasks 3–7. Keep old routes/APIs only while consumers still need them; guard unsafe writes immediately.
- [ ] Test repeated migration runs and rollback on injected migration failure. Run `npm test -- --filter migrations` and `npm run typecheck`.

**Acceptance:** no frontend status is rejected by an incompatible CHECK constraint; imports and dated payments have stable, shared typed contracts. Closed legacy reports are preserved, not silently reconstructed.

## Task 3 — Current PDF lifecycle, file actions and native copy

**Files:** create `src/main/services/documents.ts`, `src/main/lib/file-clipboard.ts`, `src/main/ipc/documents.ts`, `tests/main/documents.test.ts`; modify `src/main/lib/qr-invoice.ts`, `src/main/lib/startup-maintenance.ts`, `src/main/index.ts`. Contract owner modifies preload.

**Interfaces:** `ensureCurrentPdf(invoiceId: number): Promise<PdfResult>`; `api.documents.openInvoicePdf(id): Promise<void>`; `copyInvoicePdf(id): Promise<void>`; `revealInvoicePdf(id): Promise<void>`; `exportInvoicePdf(id): Promise<{saved: boolean}>`; `getInvoicePdf(id): Promise<PdfResult>`; `copyFileToClipboard(absolutePath: string): Promise<void>` restricted to main-process resolved paths.

Construct the service with `createDocumentService({db, folder, company})`; it returns the methods above. Production IPC supplies the active DB/folder/settings; tests supply fixtures. Read company settings per request in production through an injected getter if live updates are needed. Never make the test harness load the production bootstrap store to resolve paths.

- [ ] Add tests: changed line price creates a new PDF revision; stale generation completion cannot replace a newer invoice revision; imported bytes bypass generation; invalid QR company data gives a correctable error.
- [ ] Separate generation from writing the live destination. Stage output, persist pending revision/path, preserve previous current bytes under `.app/history/invoices/<id>/`, then atomically rename within the folder and mark the matching revision ready. On restart, reconcile pending jobs against revision and file existence/hash. A DB transaction must never be held across asynchronous PDF generation.
- [ ] Ensure copy/open/export each resolves the entity by ID and calls `ensureCurrentPdf`; reject arbitrary renderer paths. Always preserve a prior good PDF on failure. Existing invoices are marked current only after revision validation or explicit successful rebuild.
- [ ] Implement open with the OS PDF viewer, reveal with Finder/Explorer, and Save As through a native destination picker. Honour cancellation without an error toast. Imported documents always return their stored original.
- [ ] Timebox a native copy feasibility check early: use Electron 39's installed APIs, then test file paste into Finder and a local unsent Mail draft with a synthetic PDF. `clipboard.writeText(path)` is not the feature. Verify native file pasteboard representations using version-matched documentation; add a small platform adapter only if required. If unsupported, retain reveal/Save As but report PDF-copy acceptance as blocked rather than relabelling it complete. Do not upgrade Electron merely to use latest documentation.
- [ ] Run `npm test -- --filter documents`; record hashes of old/new/exported files; close the unsent draft without sending.

```ts
test('imported invoice PDF bytes remain unchanged', async () => {
  await withBooks(async ({ db, folder, company }) => {
    const original = Buffer.from('%PDF-1.4\nsynthetic fixture\n')
    const id = await seedImportedPdf(db, folder, original) // helper added to fixtures in this task
    const { ensureCurrentPdf } = createDocumentService({ db, folder, company })
    const result = await ensureCurrentPdf(id)
    assert.deepEqual(await readFile(join(folder, result.relativePath)), original)
  })
})
```

**Acceptance:** copied/exported/generated PDFs contain the latest saved price; original imports are byte-preserved; every failed generation is visible and retryable. No automatic send or sent-status transition occurs.

For a regenerated document's original path/date/customer-name change, retain the old bytes in history, promote to the new visible path, and update `pdf_path` only for the matching revision. Do not leave two apparently current PDFs in the visible folder. A file copied outside Pioneer is a separate copy: updating Pioneer cannot update an attachment already pasted into an email. The UI should offer copying the new file, never claim an already sent attachment changed.

## Task 4 — Atomic invoices and imported income

**Files:** create `src/main/services/invoices.ts`, `src/main/services/income-import.ts`, `tests/main/invoices.test.ts`, `tests/main/income-import.test.ts`; modify `src/main/ipc/invoices.ts`, `src/main/ipc/invoice-items.ts`, `src/main/ipc/time-tracking.ts`, `src/main/lib/invoice-utils.ts`. Contract owner handles bridge/type changes.

**Interfaces:** `api.invoices.save(input: SaveInvoiceInput): Promise<Invoice>`; `importPdf(input: ImportIncomeInput): Promise<{kind:'created'; invoice:Invoice} | {kind:'duplicate'; invoiceId:number; deleted:boolean}>`; `replaceImportedPdf(id, input: ImportIncomeInput): Promise<Invoice>`; existing `markPaid` accepts `PaymentInput` and returns `{invoice, transaction}` with amount derived in main; `undoPayment(id): Promise<Invoice>`; `uncancel(id): Promise<Invoice>`. Domain helper `updateInvoiceMetadata(db, id, patch)` restricts generic updates; never accepts a payment transition or computed total.

- [ ] Add failing tests for atomic invoice+lines save, zero-price line/positive total, exact date preservation, invoice number allocation beyond 999, duplicate payment/retry and edits of paid invoices through every entry point.
- [ ] Save invoice metadata, all line changes and time-entry links inside one DB transaction. Check expected revision, valid customer, source, record existence and affected closed periods. Compute total in main using rounded line totals. Increment content revision for document changes, then request PDF refresh after DB commit.
- [ ] `markPaid` supports generated and imported sources. Recalculate generated totals from items only; imported totals use reviewed document amount. Create exactly one income transaction. New paid imports are atomic with their payment and file-recovery state.
- [ ] Stage imports under the existing folder, validate PDF signature/25MB limit, compute SHA-256, and check active/deleted duplicates. Prefix internal numbers with IMP and preserve external reference. File failures do not leave an apparently ready record. Replacement archives original bytes and never rewrites them through PDFKit.
- [ ] Block invoice-item create/update/delete and linked transaction amount/date edits that bypass payment commands. Preserve historical private-paid/account data and custom due dates. Direct income without invoice remains an explicit simple transaction entry, visible in the income list without being converted into an invoice.
- [ ] Run `npm test -- --filter invoices` and `npm test -- --filter income-import`; inject failure after saving invoice metadata/before last line and verify rollback.

```ts
test('retrying a payment never doubles income', async () => {
  await withBooks(async ({ db }) => {
    const invoice = seedInvoice(db)
    const input = { date: '2026-09-18', account: 'business' as const }
    recordInvoicePayment(db, invoice.id, input) // implementation in invoices service
    assert.throws(() => recordInvoicePayment(db, invoice.id, input))
    assert.equal(
      db
        .prepare('SELECT COUNT(*) n FROM transactions WHERE invoice_id=? AND deleted_at IS NULL')
        .get(invoice.id).n,
      1
    )
  })
})
```

**Acceptance:** generated, imported-open, imported-paid and direct-income cases each have one unambiguous financial effect. Invoice creation failure is safe to retry. Paid invoice corrections require explicit reversal.

## Task 5 — Expense/payment semantics and equipment purchase

**Files:** create `src/main/services/expenses.ts`, `tests/main/expenses.test.ts`; modify `src/main/ipc/transactions.ts`, `src/main/ipc/assets.ts`, `src/main/lib/validation.ts`, `src/main/services/documents.ts` only through its owner.

**Interfaces:** `api.transactions.saveExpense(input: SaveExpenseInput): Promise<Transaction>`; `recordPayment(id: number, input: PaymentInput): Promise<Transaction>`; `undoPayment(id: number): Promise<Transaction>` for expense/capex only. `date` is payment date when paid; `document_date` remains the receipt/bill date. Unpaid entries may retain the document date in legacy `date` for compatibility, but cash queries must filter paid state before using it.

- [ ] Test December bill paid in January, null legacy status, private payment, mixed business use, unpaid totals, category deduction consistency, amount/date validation and payment reversal.
- [ ] Save expense and optional linked asset/capital expenditure in a single DB transaction. Use existing categories as snapshots of classification at entry; renaming a category must not silently reclassify old records. Explicitly changing category updates its deduction flag consistently.
- [ ] Keep paid expense amount/date editing allowed through the expense service in open periods; validate previous and next payment years. Ordinary metadata edits preserve the existing payment state/date. Undo clears paid state and restores unpaid presentation without inventing a due date.
- [ ] Persist asset `file_path` on creation; link purchase and asset. Asset sale is one-time, transactional and checked against closed-period effects. Historical asset mode never creates a current payment. Keep depreciation policy unchanged until Task 7 resolves its evidence.
- [ ] Retire direct quick-status mutation in favour of payment commands. Unsupported legacy overdue state remains visibly legacy until a due date is entered, not silently “fixed” to today's date.
- [ ] Run `npm test -- --filter expenses`; verify linked asset is not also counted as an ordinary deductible expense.

```ts
test('paying next year retains the original bill date', async () => {
  await withBooks(async ({ db }) => {
    const bill = seedTransaction(db, {
      date: '2026-12-20',
      document_date: '2026-12-20',
      payment_status: 'to_pay'
    })
    const paid = recordExpensePayment(db, bill.id, { date: '2027-01-05', account: 'private' })
    assert.equal(paid.document_date, '2026-12-20')
    assert.equal(paid.date, '2027-01-05')
    assert.equal(paid.account_type, 'private')
  })
})
```

## Task 6 — Persistent trash and explicit reversal

**Files:** create `src/main/services/trash.ts`, `src/main/ipc/trash.ts`, `tests/main/trash.test.ts`; modify domain delete/cancel handlers in invoices, transactions, assets, customers, time tracking and templates; modify `src/main/index.ts`. Shared-file edits are serialised by the lead.

**Interfaces:** `api.trash.list(): Promise<TrashItem[]>`; `restore(batchId: string): Promise<RestoreResult>`. Entity delete APIs return `{batchId: string}`. `api.invoices.uncancel(id)` from Task 4 returns cancelled unpaid invoices to draft (generated) or sent/open (imported), without fabricating a payment.

- [ ] Test invoice deletion+restoration across a DB reopen, independently deleted lines, linked time-entry conflicts, cancelled state, missing customer, closed years and original PDF retention.
- [ ] In one transaction record exactly the children/links affected and soft-delete them. Paid invoice deletion is rejected with the explicit payment-reversal action; no concealed cash deletion.
- [ ] Restore all affected rows atomically only after validating conflicts. Restore required parent dependencies removed in the same batch; block if independently deleted or changed. Re-link time entries only if still unbilled; do not steal links from another invoice.
- [ ] For template JSON deletion, preserve original bytes in hidden trash and record a restorable batch. Reads no longer rewrite valid templates; schema upgrades run explicitly and preserve originals. For assets with a purchase, distinguish hiding the asset from reversing an acquisition; prevent deletion that leaves an inconsistent purchase/report effect.
- [ ] Preserve legacy deleted DB records as a separate “older deleted items” list where restoration is safely inferable. Do not reconstruct lost template files or time links. Explain unsupported legacy restore cases without permanently deleting anything.
- [ ] Run `npm test -- --filter trash`. No purge timer, permanent delete or general edit-history engine.

```ts
test('restore does not revive previously deleted invoice lines', async () => {
  await withBooks(async ({ db }) => {
    const invoice = seedInvoice(db, { status: 'draft' })
    const oldId = seedDeletedInvoiceLine(db, invoice.id) // fixture helper added here
    const { batchId } = moveInvoiceToTrash(db, invoice.id)
    assert.deepEqual(restoreBatch(db, batchId), { restored: true })
    assert.notEqual(
      db.prepare('SELECT deleted_at FROM invoice_items WHERE id=?').get(oldId).deleted_at,
      null
    )
  })
})
```

## Task 7 — Shared financial projections and reproducible year-end

**Files:** create `src/main/services/reports.ts`, `src/main/services/period-guards.ts`, `tests/main/reports.test.ts`, `tests/main/period-guards.test.ts`; modify `src/main/ipc/year-end.ts`, `src/main/ipc/exports.ts`, `src/main/lib/year-end-utils.ts`, `src/main/lib/depreciation.ts` and affected services only through coordinated ownership.

**Interfaces:** `api.reports.overview(year): Promise<OverviewReport>`; `api.reports.yearEnd(year): Promise<YearEndReport>`; `api.yearEnd.finalize(year): Promise<YearEndReport>`; `unfinalize(year): Promise<void>`. Define `OverviewReport` with year, paidIncomeCents, paidExpenseCents, netCashCents, openIncomeCents, openExpenseCents and typed actionable rows. `YearEndReport` is a versioned JSON-serialisable payload with year, schemaVersion, sourceRevision, income/expense/private/asset/form totals in cents, display rows, manual closing balances, warnings and finalisedAt. Define all nested row types in contracts before UI consumption.

- [ ] Write golden fixtures covering unpaid expenses, business/private accounts, 50% use, private transfers, capital purchase, December/January payments, prior closed receivables, sale/depreciation and per-line rounding. Overview, annual screen and export may intentionally show different named concepts; identical named totals must match exactly.
- [ ] Implement one rounding/aggregation path. Dashboard cash = full paid income minus full paid expense/capex; exclude explicit private transfers. Annual business-use/depreciation calculations are separate fields. No invented bank balances.
- [ ] Snapshot complete annual report payload at finalisation. PDF/Excel and on-screen finalised views consume the frozen payload; include customer/category labels and asset rows needed for stable reproduction, not live joins.
- [ ] Add period guards to all mutation services, including restore and invoice-item endpoints. Evaluate before/after affected years, not merely the visible active year. Closed December invoice can receive a January payment; December report remains frozen. Asset basis changes that would alter closed-year depreciation require reopening affected years.
- [ ] Preserve existing snapshot values and exports. Mark incomplete legacy closures for review; do not auto-freeze today's recalculation as historical truth. Reopening/refinalising creates a new version while retaining the prior report.
- [ ] Verify Thurgau sale-year depreciation and supported AHV year tables against primary sources before editing those formulas. Put tax-policy arithmetic in named, year-scoped functions with boundary tests; return an unavailable estimate for an unverified year. Keep FAK/AHV secondary. Record links and effective dates in documentation.
- [ ] Run `npm test -- --filter reports` and `npm test -- --filter period-guards`; export synthetic report PDF/Excel and reconcile every named total.

```ts
test('private funding does not become business revenue', async () => {
  await withBooks(async ({ db }) => {
    seedTransaction(db, { type: 'income', amount: 1000, date: '2026-09-01' })
    seedTransaction(db, { type: 'private_einlage', amount: 500, date: '2026-09-01' })
    seedTransaction(db, {
      type: 'expense',
      amount: 100,
      account_type: 'private',
      date: '2026-09-01'
    })
    const r = buildOverviewReport(db, 2026)
    assert.equal(r.paidIncomeCents, 100000)
    assert.equal(r.paidExpenseCents, 10000)
    assert.equal(r.netCashCents, 90000)
  })
})
```

## Task 8 — Reference design, shared shell and controls

**Owner:** Claude lead for design; UI worker for implementation after visual approval. **Files:** `src/renderer/src/assets/main.css`, `App.vue`, `router.ts`, `components/Sidebar.vue`, `PageHeader.vue`, shared `components/ui/` controls, `composables/useAppState.ts`, `useTheme.ts`, `src/main/index.ts`; new `components/ui/PageShell.vue`, `components/ui/RecordList.vue`, `components/ui/RecordDetail.vue`, `docs/design/pioneer-reference.html`.

- [ ] Build a self-contained synthetic reference mockup for overview, selected income/PDF and one-page expense, following the spec's tokens. Show realistic sparse data (three items), a long client name and a mixed-use expense. This is a design artifact, not a separate frontend implementation.
- [ ] Lead compares layouts at 1200×800 and 1440×900 in dark mode, plus 1024×700 and light-mode sanity check. Get Leon's visual acceptance before propagating the design to all screens. No second broad product questionnaire.
- [ ] Implement token changes and common page/list/detail patterns in existing Vue components. `PageShell` owns heading/actions/content padding; `RecordList` owns loading/error/empty/filtered-empty slots and selection; `RecordDetail` owns detail heading/actions/body. Keep domain fields in domain components.
- [ ] Define `RecordList` props `{loading:boolean; error:string|null; empty:boolean; filteredEmpty:boolean}` and events `retry`, `clearFilters`; selected row rendering remains in its default slot. `RecordDetail` props `{title:string}` and events `back`, with named actions/default slots. Avoid a generic schema-driven form engine.
- [ ] Associate labels/help/errors with input IDs; reconcile modal/teleported-select keyboard focus; add dialog semantics to overlays or remove obsolete overlay use. Disable repeated saves; keep button labels stable while loading. Give ordinary toasts polite live regions and actionable errors assertive treatment.
- [ ] Add the year switcher and approved navigation/redirects. Preserve year/filter/selection when returning from edit. Do not reset state silently after failed setting saves. Remove rolling amounts and decorative charts from the overview implementation in Task 11.
- [ ] Check computed contrast, Tab/Shift+Tab, Escape, return focus, reduced motion, native titlebar drag region and window resizing. Use visual/interaction checks for styling; do not write tests that merely assert CSS classes.

**Acceptance:** one coherent set of controls used by all new editors, no dark-blue backgrounds, no regressions for saved light/system preferences. Reference screenshots become the worker specification.

## Task 9 — Income list, invoice editor, import and PDF actions

**Files:** modify `views/Invoices.vue`, `views/transactions/InvoiceTransactionWizardPage.vue` (replace with route-compatible one-page editor), invoice detail/status/payment components, `composables/useInvoices.ts`, `components/Sidebar.vue` through shell owner; create `views/income/IncomeImportPage.vue`, `views/income/DirectIncomePage.vue`, `components/invoices/InvoiceEditor.vue`, `components/invoices/InvoiceDocumentActions.vue`.

**Consumes:** Tasks 3/4/6/8 contracts. Preserve router aliases while replacing old wizard content. Income list combines invoices and standalone income transactions using stable prefixed keys; linked payment transactions are never displayed as additional income rows.

- [ ] Replace generic status selects with explicit state-appropriate actions. Status text remains a badge. Imported vs generated source is a small secondary label, not separate navigation.
- [ ] Build the one-page invoice editor with inline customer creation, optional templates, preserved custom due date and validated lines. Save through `invoices.save` only. Return to the selected record after save.
- [ ] Add PDF import drop and picker, review form beside original, optional paid/date/account controls, foreign-currency CHF confirmation and duplicate-record navigation. Plain PDF import requires no OCR key or customer address.
- [ ] Add copy/open/reveal/Save As actions that call document APIs and show truthful completion. Key preview reloads by invoice ID and revision; preserve last good preview with a visible outdated label during a generation failure.
- [ ] Add direct income entry (amount/date/description/account, optional attachment) for existing standalone records and cases without invoices. It uses guarded transaction creation and appears exactly once in overview/report totals.
- [ ] Native scenario: create CHF 100 invoice → copy PDF → change line to CHF 150 → save → preview/copy shows CHF 150 → mark full payment → undo payment → cancel/uncancel → delete/restore. Do the same open/paid flow with an imported PDF without modifying its bytes.
- [ ] Verify loading, empty list, filtered-empty, failed generation, missing file, failed save and duplicate import. Run typecheck plus targeted invoice/import/document tests.

**Acceptance:** Leon can obtain an up-to-date attachment and record its payment without navigating four wizard steps. No action sends the document externally.

## Task 10 — One-page expenses and private entries

**Files:** `views/Expenses.vue`, `views/transactions/ExpenseTransactionWizardPage.vue`, `PrivateTransactionWizardPage.vue`, `components/transactions/TransactionDetailPanel.vue`, `TransactionDialog.vue`, `composables/useTransactionStatusQuickEdit.ts`, `useTransactions.ts`; create `components/transactions/ExpenseEditor.vue`, `components/transactions/PaymentFields.vue`.

- [ ] Use the shared receipt/form layout. Keep business-use percentage and payment account visible; optional receipt/project/notes do not force a wizard. Payment controls show date only when paid and due date only when open.
- [ ] Route all expense edits, including journal edits and quick actions, through the same service and editor. Remove duplicated OCR/persistence logic after all consumers switch.
- [ ] OCR remains an explicit “Beleg erkennen” action; results are suggestions to review, no auto-submit or silent external upload. Show missing-key setup path and foreign-currency warning. A manually entered receipt does not require OCR.
- [ ] Private deposit/withdrawal becomes a compact single form with direction/date/amount/account. It never appears in paid business revenue. Equipment option invokes the atomic expense+asset operation.
- [ ] Test manually: privately paid CHF 200 phone bill at 50% use; unpaid December invoice paid in January; edit a legacy null-status expense; asset purchase; cancelled form; unreadable receipt. Check that category changes have identical deduction effects in list/detail/editor paths.
- [ ] Run expense/report tests and typecheck; lead verifies no common status/receipt logic remains in unused duplicate components.

**Acceptance:** one-step ordinary expense entry, business/private flag preserved, no required raw OCR controls, and no accidental change from paid to unpaid on edit.

## Task 11 — Overview, year-end, settings, trash and secondary consistency

**Files:** `views/Dashboard.vue`, `views/Settings.vue`, `views/Organisation.vue`, `views/year-end/` views, `views/Customers.vue`, `Assets.vue`, `TimeTracking.vue`, `InvoiceTemplates.vue`, `components/ui/Toast.vue`, `ToastContainer.vue`, `composables/useToast.ts`; create `views/Trash.vue`, `components/settings/` sections as needed, `composables/useReports.ts`.

- [ ] Replace overview's duplicate charts/calculations with `reports.overview`: three paid cash figures, a short open-items list, recent activity and direct create/import/expense actions. Include outstanding items from older document years if still open, clearly labelled, while cash totals remain selected-year only.
- [ ] Build year-end review/summary/export around `YearEndReport`. Display completeness warnings, manual closing balances, the frozen/legacy status and explicit reopen. Preserve export formats and verify matching figures. Hide AHV under secondary estimate details.
- [ ] Move categories/projects into Settings, templates beside invoice creation, diagnostics under an expander. Update linked routes and historical label resolution; archived projects/categories remain displayable/filterable on old entries.
- [ ] Add trash list and restore action, plus toast action `{label:string; run:()=>Promise<void>}` to the existing toast API. Undo action disables while running; errors leave the row in trash. Toast timeout never controls whether a record remains restorable.
- [ ] Restyle secondary views using the approved controls without changing their business scope. Fix known asset attachment and template-read side effects already covered by services; keep time rounding behaviour visible and unchanged unless separately agreed.
- [ ] Walk every route and verify no dead sidebar links, contradictory labels, two competing editors or inaccessible dropdowns remain. Review native keyboard navigation and empty states.

**Acceptance:** common settings have understandable homes; deleted items survive restart and can be restored; reports and exports share the same payload.

## Task 12 — Integration, existing-data rehearsal and final acceptance

**Owner:** Claude lead with independent code review by a capable worker. **Files:** regression tests above, `docs/SPEC.md`, `ARCHITECTURE.md`, `CONTEXT.md`, `DB_SCHEMA.sql`, `RELEASE_RUNBOOK.md`, `README.md`, `CHANGELOG.md`; new `docs/verification/pioneer-refinement.md`.

- [ ] Re-run focused tests after integration, then `npm test`, `npm run typecheck`, `npm run build`, and lint for changed code plus the recorded baseline. Resolve new failures; do not expand into unrelated formatting cleanup.
- [ ] Perform migration on a synthetic version-8 fixture containing paid/open/deleted invoices, null-status expenses, historical assets, time links, archived labels, PDFs and legacy finalised snapshots. Compare IDs, totals, attachments and snapshot values before/after.
- [ ] Rehearse rollback: stop the app; preserve the failed new folder; restore the coherent pre-migration DB/settings/history backup and old application together. Do not point the old binary at a migrated database or restore only the DB when files changed. Work added after the backup needs explicit reconciliation, not silent discard.
- [ ] Native acceptance at 1200×800 dark: create/copy/edit/copy invoice; QR present and amount correct; import Trackable-like PDF; manual full payment; private expense; delete/restore after restart; December/January case; export/finalise/reopen. Use only synthetic data and unsent drafts for attachment testing.
- [ ] Check 1024×700, 1440×900, light/system theme, keyboard-only completion and long labels. Inspect PDF pagination with many lines, CHF rounding and non-ASCII names. Verify normal app restart and failure recovery.
- [ ] Independent review focuses on paid/closed-period bypasses, partial writes, stale PDF sharing, duplicate income, destructive migration, linked restoration and cross-platform fallback behaviour. Lead reproduces high-priority findings before deciding fixes.
- [ ] Update docs to match actual formulas/behaviour and distinguish the database's local synced-folder support from unsupported concurrent editing. Package a local build; no publishing command is part of this task.
- [ ] Present Leon with the local build/screenshots, passing checks, exact limitations and any remaining blockers. Do not call the redesign complete if actual PDF copy, restore or report consistency is unverified.

## Acceptance matrix

| Requirement                     | Owning tasks | Proof                                                                     |
| ------------------------------- | ------------ | ------------------------------------------------------------------------- |
| Fresh setup and safe reopen     | 0–1          | Empty/legacy DB tests, committed WAL row survives crash                   |
| Current PDF after price change  | 3–4, 9       | Preview plus pasted/exported file shows new amount                        |
| Trackable/external PDF income   | 2–4, 9       | Original hash unchanged, one income effect after full payment             |
| Manual full payment only        | 4–5, 9–10    | No partial/payment-initiation controls; date/account tested               |
| Restore deletion/reverse action | 6, 11        | Restart then restore; correct children and financial effect               |
| Business/private expenses       | 5, 7, 10     | Full cash vs business share and private funding fixture                   |
| Net flow clearly labelled       | 7, 11        | Paid/date-based overview; private transfers excluded                      |
| Simple Thurgau year-end         | 7, 11        | UI/PDF/Excel named totals agree and frozen output stays stable            |
| Folder/PDF preservation         | 1–3, 6, 12   | File manifest, hashes and rollback rehearsal                              |
| Neutral macOS dark UI           | 8–11         | Approved native screenshots and keyboard checks                           |
| No unnecessary expansion        | All          | No bank/Trackable integration, VAT, partial payments or framework rewrite |

## Evidence and unresolved verification work

The audit's full build/lint/typecheck and native preview did not complete. Task 0 must establish these before claiming a green baseline. All APIs and schema additions above are proposed contracts, not existing implementation.

PDF clipboard support is a native acceptance risk, not an assumed Electron one-liner. Version-matched [Electron 39.2.6 clipboard documentation](https://raw.githubusercontent.com/electron/electron/v39.2.6/docs/api/clipboard.md) documents raw formats but does not guarantee file attachment paste into every application. The early spike must prove the target behaviour without sending a message.

Preserving journals follows [SQLite's WAL documentation](https://www.sqlite.org/wal.html). Keeping the local synced folder is a user requirement; it does not imply safe simultaneous editing across computers. No automatic storage relocation is proposed.

Before changing tax formulas use the [2026 AHV/IV leaflet](https://www.ahv-iv.ch/p/2.02.d) and current Thurgau guidance for the relevant year. Existing source comments are not adequate legal verification. Unsupported policy years receive explicit unavailable estimates rather than fabricated calculations.

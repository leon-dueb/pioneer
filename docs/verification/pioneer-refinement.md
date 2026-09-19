# Verification log — Pioneer refinement

Companion evidence file to `docs/superpowers/plans/2026-09-18-pioneer-refinement.md` and
`.superpowers/sdd/2026-09-18-pioneer-refinement/progress.md`. Full task narratives live in the
per-task reports under `.superpowers/sdd/2026-09-18-pioneer-refinement/task-N-report.md`; this
file tracks actual commands and their actual results so a later session can verify without
re-deriving them. Synthetic fixtures only; no real bookkeeping folder was opened.

## Environment baseline (Task 0)

- `node: 26.8.1`, `electron: 39.8.3`, `better-sqlite3: 12.8.0` — Node 26 cannot load the
  installed native `better-sqlite3` build (`NODE_MODULE_VERSION` mismatch, `ERR_DLOPEN_FAILED`).
  The same module loads fine inside the installed Electron binary run with
  `ELECTRON_RUN_AS_NODE=1`. The test harness (`npm test`) therefore runs through the Electron
  binary in Node mode.
- **Known, still-open limitation:** a normal Electron GUI launch aborts before Pioneer
  JavaScript runs on this host (macOS 27.0 / Electron 39.8.3 — `SIGABRT` in
  `_RegisterApplication`/`NSApplication`, confirmed via the macOS diagnostic report). No native
  window or screenshot has been produced. Treat native visual verification as **blocked**, not
  passed, until the Electron version or host changes. Do not re-diagnose this same failure
  repeatedly.

## Task 0 — reproducible test harness

```
$ npm test
PASS storage opens a temporary SQLite database, selects one, and closes it
PASS dev audit fixture is created by the installed Electron runtime
2/2 passed

$ npm run typecheck:node
exit 0
```

Full Vue typecheck/build/uncached lint did not complete inside Task 0's command time limit;
recorded as an open baseline item, not claimed as passing.

## Task 1 — durable database initialisation

```
$ npm test -- --filter migrations
PASS migrations upgrade genuine historical v1-v8 fixtures without losing sentinel rows
PASS migrations recover an interrupted initial schema with user_version zero without overwriting rows
2/2 passed

$ npm test -- --filter storage
2/2 passed

$ npm run typecheck:node
passed
```

## Task 2 — schema 9, contracts, invoice-source boundary

Implementation commit `fab6a3b`. Review found two Important gaps: mid-migration rollback
evidence, and invoice-source validation at an actual write boundary. Both were addressed in
fix-round commit `acf68c9`, which reported:

```
$ npm test -- --filter migrations   # 5/5
$ npm test -- --filter invoice      # 1/1
$ npm run typecheck                 # claimed passing
```

### Scoped re-review of `fab6a3b..acf68c9` (this session)

Both recorded findings verified fixed at the write boundary:

- **Rollback evidence:** `migrateDatabase`'s test-only `afterV9Mutations` hook now throws
  *after* v9's real DDL/data mutations, still inside the transaction. The test proves
  `user_version` stays at 8, the `source` column and `deletion_batches` table disappear, legacy
  `payment_status` is restored to `NULL`, and a subsequent normal run reaches v9 correctly.
- **Invoice-source boundary:** `validateLegacyInvoiceSource` now runs inside the
  `invoices:create` and `invoices:update` handlers, before the `INSERT`/`UPDATE` executes.

Re-ran the three claimed checks directly against `acf68c9` (clean tree, only the preserved
untracked `docs/design/`):

```
$ npm test -- --filter migrations
5/5 passed

$ npm test -- --filter invoice
1/1 passed

$ npm run typecheck
src/renderer/.../ExpenseTransactionWizardPage.vue: error TS2739 (missing document_date, due_date, payment_date_inferred)
src/renderer/.../InvoiceTransactionWizardPage.vue: error TS2345 (missing source, external_number, ...)
src/renderer/.../PrivateTransactionWizardPage.vue: error TS2739 (missing document_date, due_date, payment_date_inferred)
```

**The reported "full typecheck: passing" was false.** `fab6a3b` widened the shared `Invoice`
and `Transaction` types with required fields, but `src/preload/index.d.ts` /
`src/preload/index.ts` still declared `create()` as the raw `Omit<Invoice|Transaction, 'id' |
'created_at' | 'deleted_at'>`, and two renderer wizard pages carried the same wide inline
annotation. The internal `invoices.ts` handler had already been correctly narrowed
(`InvoiceCreateInput`); that narrowing was never propagated to the preload/renderer boundary or
mirrored for transactions. This was present at `fab6a3b` already (confirmed via `git diff
66c4dc8..fab6a3b -- src/shared/types.ts`), not introduced by the fix round.

**Repair (this session, lead-owned integration fix, outside Task 2's declared file list by
necessity):**

- Added `InvoiceCreateInput` and `TransactionCreateInput` to `src/shared/contracts.ts` as the
  canonical "legacy generic writer" create shapes (each omits the fields that writer doesn't
  set), replacing the ad hoc local type in `invoices.ts` and the untyped inline `Omit<...>` used
  for transactions.
- Repointed `src/main/ipc/invoices.ts`, `src/main/ipc/transactions.ts`,
  `src/preload/index.ts`, `src/preload/index.d.ts`, `ExpenseTransactionWizardPage.vue`, and
  `PrivateTransactionWizardPage.vue` to import these from `src/shared/contracts.ts`.
- Found and fixed a second, unrelated pre-existing break while running the full suite (not
  caused by Task 2): `scripts/dev-audit-fixture.cjs` read `SCHEMA_V1` out of `src/main/db.ts`,
  but Task 1 (`f9f951b`) moved `SCHEMA_V1` into `src/main/migrations.ts` without updating this
  Task-0-owned fixture script, so `npm test -- --filter dev audit` had been failing since Task 1
  landed (8/9 → 9/9 after the one-line path fix). This is a distinct stale-reference bug, not
  the documented Electron/macOS abort.
- Closed a latent data gap surfaced by the same read-through: the legacy `transactions:create`
  `INSERT` never set `document_date`, so every transaction created through it after migration 9
  would silently get `document_date = NULL` while migration 9 backfills `document_date = date`
  for every pre-existing row. Extracted the row-shaping logic into
  `src/main/lib/transaction-write.ts::buildTransactionCreateRow` (mirroring the
  `invoice-write-validation.ts` pattern) so it's independently testable, defaulted
  `document_date` to the write's own `date` there, and added
  `tests/main/transaction-boundary.test.ts`. RED was produced honestly by temporarily forcing
  `document_date: null` in the helper and observing the assertion fail for that exact reason,
  then reverting:
  ```
  $ npm test -- --filter "transaction boundary"
  FAIL transaction boundary defaults document_date to the write date and normalises nullable fields
  AssertionError: expected '2026-03-05', got null
  0/1 passed
  ```
  GREEN after reverting the temporary break:
  ```
  $ npm test -- --filter "transaction boundary"
  PASS transaction boundary defaults document_date to the write date and normalises nullable fields
  1/1 passed
  ```
- Removed two dangling `export type { ... } from '../../shared/contracts'` re-exports left in
  `invoices.ts`/`transactions.ts` after every consumer was repointed straight at
  `shared/contracts.ts` — nothing imported through them (grep-confirmed).

Final verification after the repair:

```
$ npm test
PASS storage opens a temporary SQLite database, selects one, and closes it
PASS storage recovers committed WAL data and creates a pre-migration backup manifest
PASS migrations upgrade genuine historical v1-v8 fixtures without losing sentinel rows
PASS migrations recover an interrupted initial schema with user_version zero without overwriting rows
PASS migrations v9 preserve legacy financial rows, PDFs, and finalised snapshots
PASS migrations v9 roll back all schema changes when its body fails
PASS migrations contract validation rejects invalid dates, amounts, percentages, sources, and unconfirmed CHF imports
PASS invoice boundary defaults legacy creates to generated and rejects unsupported sources
PASS transaction boundary defaults document_date to the write date and normalises nullable fields
PASS dev audit fixture is created by the installed Electron runtime
10/10 passed

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run lint
733 problems (54 errors, 679 warnings) — all pre-existing, all in files untouched by this
session (generated .test-out/ output, scripts/dev-audit.mjs, scripts/dev-audit-fixture.cjs,
tests/main/storage.test.ts, and repo-wide prettier formatting debt). Confirmed via
`awk` scan that none of the 54 real errors fall in any file this session edited. Not fixed —
out of scope for Task 2 and pre-existing; flagged here rather than silently left unmentioned.

$ npm run build
vite building main/preload/renderer... all three succeed
✓ built in 4m 13s
exit 0
```

`npm run build` had never completed in this project before (Task 0 hit a 30s command cap; every
report since inherited that as an open unknown rather than a result). It just needed a longer
budget — the renderer step alone takes ~4 minutes, mostly Rollup bundling 1700+ modules. This
clears that standing baseline blocker: main, preload and renderer all build cleanly with no
errors or warnings on the current tree.

Task 2 is now considered complete: both original findings verified fixed at their write
boundaries, the false typecheck claim corrected, the underlying break repaired with real
test coverage (not just a green suite that happened not to touch the changed line), and the
full suite plus full typecheck actually green.

## Task 3 — current PDF lifecycle, file actions, native copy

Full narrative in `.superpowers/sdd/2026-09-18-pioneer-refinement/task-3-report.md`. Summary:

- `src/main/services/documents.ts::createDocumentService` owns `ensureCurrentPdf`: staged
  generation to `.app/pending/invoices/`, history preservation to
  `.app/history/invoices/<id>/`, atomic rename onto the deterministic visible path, and a
  synchronous freshness re-check that lets a faster/newer generation win over a slower/stale
  one instead of being clobbered by it. Imported invoices are served byte-unchanged and never
  regenerated.
- `src/main/lib/startup-maintenance.ts::reconcilePendingInvoicePdfs` (wired into `index.ts`
  right after `initDB`) discards any generation left mid-flight by a crash, without ever
  resurrecting or guessing at the interrupted revision.
- `src/main/lib/qr-invoice.ts`: fixed a real spec violation — incomplete/invalid company QR
  data used to silently produce a QR-less PDF with a small warning line; it now throws a
  specific, correctable error before writing any file. Shared with the still-active legacy
  `invoices:generatePdf` path, so that fix applies there too with no separate change needed.
- `src/main/lib/file-clipboard.ts::copyFileToClipboard`: implemented via macOS `osascript …
  "set the clipboard to (POSIX file …)"`, not Electron's clipboard API — the installed
  Electron 39.8.3's own `electron.d.ts` only has the old synchronous clipboard API, not the
  newer async `ClipboardItem`/`text/uri-list` API the "latest" electronjs.org docs describe
  (checked the installed type definitions directly rather than trusting the docs site's
  version). The macOS mechanism itself is empirically verified on this host (`osascript -e
  'clipboard info'` reports a real file reference after the call); Pioneer calling it
  end-to-end through a real paste into Finder/Mail is **not** verified, for the same blocked-GUI
  reason as every native check since Task 0.
- `src/main/ipc/documents.ts` wires all five plan-specified `documents:*` channels; the preload
  bridge for them already existed from Task 2 with matching signatures, so no preload change
  was needed.
- Test-harness fix: `pdfkit` resolves its font files relative to its own `__dirname`;
  `scripts/test-main.mjs`'s esbuild bundle had it inlined, pointing those reads at `.test-out/`
  instead of `node_modules/pdfkit/`. Added `pdfkit` to the bundle's `external` list — this was
  the first task to actually exercise PDF generation in a test, so the gap was latent, not a
  regression.
- **TDD process note:** this task's core logic was designed and implemented before its tests,
  not test-first as the handoff requires. Recorded plainly rather than retrofitted; one genuine
  RED did occur organically (the pdfkit/Helvetica.afm failure above). Task 4 onward should
  write tests before the service code they cover.

```
$ npm test
15/15 passed

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0

$ npx eslint <every file this task touched, plus --fix>
0 errors
```

Not done, explicitly deferred: the old `invoices:generatePdf`/`regenerateIfSent` handlers still
write in place (no staging/history/atomicity) — acceptable since no renderer code calls the new
`documents:*` path yet (UI work is Tasks 9–10, gated on Leon's visual approval). Native
open/copy/reveal/export through a real running window remain unverified, same root cause as
every prior native-GUI limitation.

### Post-commit fix — failed promotion could delete the prior good file

A second self-review after committing `a622f7c` found a real ordering bug: on a path-changing
edit (customer renamed, so the deterministic filename moves), `regenerate` deleted the old
visible file *before* confirming the `renameSync` that places the new one had actually
succeeded — so a rename failure (cross-device link, permission, a sync client holding a lock)
left neither file in place, violating "always preserve a prior good PDF on failure." None of
the original four tests caught it; all exercised the happy path.

Fixed by reordering to copy-to-history → `renameSync` → only then remove the old file at a
since-moved path, with `renameSync` wrapped so a failure discards the pending file, clears
`pdf_pending_path`/`pdf_pending_revision`, and leaves the DB (and therefore the prior good
file) untouched. Verified genuinely, not just written to pass: reverted the reordering, ran the
new test — it failed with the file actually missing — then restored the fix and confirmed
green.

```
$ npm test
16/16 passed

$ npm run typecheck / npm run build / npx eslint --fix (2 files)
all clean
```

DB_SCHEMA.sql was also checked against schema 9 (source/content_revision/pdf_revision/
pdf_pending_*/document_date/payment_date_inferred/deletion_batches/year_end_reports) — already
correct, no update needed.

## Task 4 (batch 1) — atomic invoices: write-path correctness

Full narrative in `.superpowers/sdd/2026-09-18-pioneer-refinement/task-4-report.md`. This batch
was written test-first throughout (the explicit process fix from Task 3's note). Highlights:

- Fixed `nextInvoiceNumber`'s past-999 lexicographic-vs-numeric ordering bug.
- Fixed a real Task-3-introduced regression: `invoices:markSent` used to swallow a PDF
  generation failure with a `console.warn`, which — now that incomplete QR data throws instead
  of silently omitting the payment section — meant an invoice could become "sent" with no PDF
  and no visible error. `markInvoiceSent` now generates first and lets a failure block the
  status change.
- Built atomic `saveInvoice` (create/update + items + total + content_revision + time-entry
  links, one transaction), consolidated `generatePdf`/`regenerateIfSent`/`getPdfPreview`/
  `markSent` onto Task 3's document service (deleting the old ad hoc, non-staged PDF writer),
  closed a paid-invoice item-mutation gap (create/update, not just delete), and — the seam this
  whole pairing turns on — made `content_revision` bump on every invoice-content write path,
  not just the new one, since the only working invoice editor today still uses the legacy
  fragmented `invoiceItems.*` + `invoices.update` sequence.
- Unified `markPaid` onto `PaymentInput`, removing the legacy payload overload from preload
  entirely (both `.ts` and `.d.ts`) so a stale call site fails typecheck, not just runtime —
  coordinated with the two renderer files that actually call it.

```
$ npm test
25/25 passed

$ npm run typecheck / npm run build / npx eslint --fix
all clean
```

Deferred to its own commit per the plan's split: `income-import.ts` (SHA-256, size/signature
validation, duplicate detection, IMP numbering).

## Task 4 (batch 2) — income-import.ts

Full narrative in `task-4-report.md`. Before starting: found and closed a real gap — `markPaid`
on an imported invoice was untested and unreachable (`assertInvoiceStatusTransition` only
allows `sent → paid`; nothing put an import into `'sent'`). Decision: `importPdf` creates open
imports directly in `'sent'` status (the invoice already exists in the world), no transition
table change needed. Moved `markPaid`/`undoPayment` into `createInvoiceService` for
testability, same pattern as the rest of the service.

`createIncomeImportService::importPdf`/`replaceImportedPdf`: signature/size validation before
any DB access, SHA-256 duplicate detection (active + soft-deleted) inside the same synchronous
transaction as the insert (no interleaving window for two rapid imports), promotion before the
row insert's dependent work so a later failure rolls back cleanly, atomic paid-at-import,
history-archival on replace (never re-encoded through PDFKit).

```
$ npm test
38/38 passed

$ npm run typecheck / npm run build / npx eslint --fix
all clean
```

**Task 4: complete** (both batches).

## Task 5 — expense/payment semantics and equipment purchase

Implementation commit `55a6b61`, already on the branch when this session (resumed) started.
Full narrative in `.superpowers/sdd/2026-09-18-pioneer-refinement/task-5-report.md`. This session
critically re-reviewed it rather than trusting the commit message, against the plan's five
highest-risk points: (a) `capital_expenditure` transactions from an asset purchase are never also
`is_deductible`; (b) `recordPayment` leaves `document_date` untouched (verified against the plan's
own literal December→January test case); (c) `undoPayment` reverts to unpaid without inventing a
due date; (d) the transaction+asset insert is one real `db.transaction()`, proven atomic by a
forced-rollback test; (e) the renderer's quick-status pill (`useTransactionStatusQuickEdit.ts`,
`TransactionDetailPanel.vue`) calls `recordPayment`/`undoPayment` for the paid/unpaid transition,
backstopped by an IPC-level guard in `transactions:update` rejecting a bare
`payment_status: 'paid'` mutation. All five held up; no implementation changes were needed.

Environment-only fix this session: `scripts/test-main.mjs` now passes `--no-sandbox` to Electron
when running as root (this session's Linux container, distinct from the prior session's macOS
host), so the real `app` module stays available instead of falling into the
`ELECTRON_RUN_AS_NODE` fallback, which has no `app` and would break `electron-store`. The
pre-existing macOS SIGABRT fallback is untouched.

```
$ xvfb-run -a npm test
57/57 passed

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0

$ npx eslint --fix scripts/test-main.mjs
0 errors, 0 warnings
```

**Task 5: complete**, both batches of critical review passed.

## Task 6 — persistent trash and explicit reversal

Full narrative in `.superpowers/sdd/2026-09-18-pioneer-refinement/task-6-report.md`. Test-first:
`tests/main/trash.test.ts` written against the not-yet-existing service, confirmed failing to
compile/run, then implemented. One deliberate RED/GREEN cycle on the highest-risk invariant
(never stealing a re-billed time entry back on invoice restore) confirmed a real failure for the
right reason before reverting to the fix.

New `src/main/services/trash.ts` (`list`/`restore`/one `delete*` per domain) and
`src/main/ipc/trash.ts` wire `trash:list`/`trash:restore` (preload bridge already existed from
Task 2). All six domain delete handlers (invoices, transactions, assets, customers, time
tracking, invoice templates) now delegate to it and return `{batchId}` (new `DeleteResult`
contract; preload `.d.ts` widened — verified non-breaking, since every renderer call site
discards the resolved value). A capital-expenditure transaction and its linked asset are trashed
and restored together as one acquisition; an asset created by a purchase cannot be deleted
directly (must delete the purchase transaction instead). Time-entry re-linking on invoice restore
is per-entry best-effort — an entry independently deleted or re-billed elsewhere is left alone,
never stolen back. A local `isYearClosed` guard (checks `year_end_reports`) blocks delete/restore
in closed years ahead of Task 7's own `period-guards.ts`, which should absorb this same check
rather than duplicate it. Legacy pre-Task-6 soft-deleted rows (no batch) are surfaced in the trash
listing with `legacy: true` and can only ever restore the bare row — never reconstructing invoice
items or a lost time-entry link.

Independent bug fixed in the same files: `invoiceTemplates:list`/`get`/`apply` used to rewrite the
template file on every read (bumping `updatedAt`) even when nothing needed migrating — violates
the plan's explicit "reads no longer rewrite valid templates." Fixed to migrate only in memory for
read paths; disk writes happen only through an explicit `create`/`update`.

```
$ xvfb-run -a npm test
72/72 passed (57 prior + 15 new)

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0

$ npx eslint <every file this task touched>
0 errors, 0 warnings
```

**Task 6: complete** (backend). No renderer Papierkorb screen yet — that is Task 11's own
deliverable per the plan's file list; the IPC surface is ready for it.

## Task 7 — shared financial projections and reproducible year-end

Full narrative in `.superpowers/sdd/2026-09-18-pioneer-refinement/task-7-report.md`. Test-first;
one deliberate RED/GREEN cycle on a real found bug (below), plus two integration tests proving
the period guards work end-to-end, not just in isolation.

**Primary-source access was genuinely blocked in this environment**: `WebFetch` to `ahv-iv.ch`,
`estv.admin.ch`, `estv2.admin.ch`, `steuerverwaltung.tg.ch`, `steuerpraxis.tg.ch` and `svztg.ch`
all returned `EGRESS_BLOCKED` — confirmed via the proxy status endpoint and its own README, which
says to report a blocked host rather than work around it. `WebSearch` (unproxied) still gave
dated, cross-corroborated 2026 figures for the AHV self-employed sliding scale (floor 10'100,
ceiling 60'500, rate 5.371–10%, minimum CHF 530 — matches the app's pre-existing hardcoded
values), implemented as a named year-scoped table in new `src/main/lib/ahv-rates.ts`, valid for
2026 only. **FAK Thurgau could not be resolved**: two sources disagree (SVZTG's own news says 1.4%
for 2026 down from 1.5%; a differently-numbered fund's PDF shows 1.3%, matching the app's old
hardcoded value but not clearly the same fund) — left explicitly `unavailable` rather than
guessing between them; both candidates and sources recorded in the module. The Thurgau sale-year
depreciation half-year convention in `depreciation.ts` was **not changed** — no quotable
primary-source text could be reached either way — left exactly as-is with the open question
recorded for Leon rather than silently kept as if verified.

New `src/main/services/period-guards.ts` (`isYearClosed`/`assertYearOpen`) is now the one shared
rule, replacing Task 6's local copy, and is wired into every mutation path the plan names:
`expenses.ts` (saveExpense/recordPayment/undoPayment), `invoices.ts`
(saveInvoice/markPaid/undoPayment), `invoice-items.ts` (create/update/delete). Each guard checks
the *correct* year for its own effect — a payment/undo checks only the payment year, never the
document year, so a closed December bill/invoice can still receive a January payment, matching
the plan's own literal acceptance line.

New `src/main/services/reports.ts` supplies `buildOverviewReport` (paid cash figures, integer
Rappen) and `computeYearEndFigures`/`buildYearEndReport`/`finalizeYearEndReport`/
`unfinalizeYearEndReport` (the Formular 14 profit chain, versioned against `year_end_reports`).
The year-end formula was ported verbatim from `YearEndPage.vue`'s existing working computation
rather than re-derived — and in porting it, found `exports.ts`'s independent copy had drifted:
its `privateDepositsImplicit` was missing the UI's `is_deductible === 1` filter, so a business
expense paid privately under the shipped non-deductible `"Steuern/AHV"` category would silently
inflate the *exported PDF's* private-contributions figure without showing up that way in the app
— a real UI/export disagreement, confirmed via a genuine RED/GREEN cycle (`300 !== 0` when the
filter is removed). `exports.ts` now calls the shared function instead of keeping its own copy.

New `reports:overview`/`reports:yearEnd` IPC channels (preload bridge already existed from Task
2). `yearEnd:finalize`/`yearEnd:unfinalize` (the legacy, UI-consumed channels) now also freeze/
reopen the new versioned payload alongside their existing snapshot logic, without changing their
return contract — `YearEndPage.vue` itself is Task 11's file, not Task 7's, so its still-working
duplicate client-side computation was deliberately left alone rather than broken early; see the
report for the full reasoning on this scope decision.

```
$ xvfb-run -a npm test
91/91 passed (19 new: 6 ahv-rates + 4 period-guards + 9 reports, plus 2 integration tests folded
into expenses.test.ts/invoice-service.test.ts)

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0

$ npx eslint <every file this task touched>
0 errors, 0 warnings
```

**Task 7: complete for its backend scope.** FAK Thurgau rate and the depreciation sale-year
convention remain open, unresolved policy questions requiring primary-source access this
environment could not reach — flagged for Leon, not guessed at.

## Task 12 — integration, migration rehearsal, documentation, final review (partial)

Full narrative in `.superpowers/sdd/2026-09-18-pioneer-refinement/task-12-report.md`. Summary:

- Full regression re-run: 91/91 tests, both typecheck steps, and the build all still green.
- Migration/rollback rehearsal: already covered by Tasks 1–2's own automated fixtures (genuine
  v1–v8→v9→v10 upgrade with realistic mixed data, forced-failure rollback, crash-recovered WAL,
  backup manifest) — re-verified passing, not re-derived from scratch.
- **One more real period-guard gap found and closed**: `assets:sell` had no closed-year guard at
  all (selling an asset affects both the sale year and, retroactively, its depreciation history
  back to the purchase year). Fixed; **not covered by an automated test** — `assets:sell` lives
  inline in an IPC handler rather than an injectable service the way `expenses.ts`/`invoices.ts`
  do, so it can't be exercised the same way without a larger refactor out of this pass's scope.
  Recorded as a known gap, not silently claimed as tested.
- **Lint-scope bug fixed**: `eslint.config.mjs` never excluded `.test-out/` (the bundled test
  runner artifact), which had grown to dominate `npm run lint`'s output (14,706 problems, up from
  Task 2's documented 733) as the suite grew across Tasks 3–7. Excluded it; real lint count is now
  50 problems (7 errors), all pre-existing in `scripts/dev-audit*` and outside every file this
  whole session touched.
- **Self-correction recorded**: a stray `eslint --fix` invocation in this session was given a bad
  second path argument and reformatted a broad set of unrelated, pre-existing files. Caught before
  committing anything (verified nothing outside the repository was touched, and the changes were
  reformatting only), reverted every one of those files with `git checkout --`, keeping only the
  intended change.
- Documentation corrected: `docs/ARCHITECTURE.md` gained a "Main-process services" section and
  corrected `Transaction`/`Invoice`/`Asset` type stubs that had gone stale; `docs/SPEC.md`
  corrected the invoice-delete scope and flagged (not silently resolved) the sale-year
  depreciation contradiction between its own text and the actual `depreciation.ts` code —
  precisely the contradiction the design spec asked Task 7 to resolve, which Task 7's own report
  already recorded as blocked by this environment's network egress policy; `CHANGELOG.md` gained
  an `[Unreleased]` entry for the backend work, marked "(backend, no UI yet)."
- **Native acceptance: still blocked, new evidence recorded.** This session's host (Linux
  container, root) does not reproduce the documented macOS SIGABRT — a plain `--no-sandbox`
  launch under `xvfb-run` exits 0 without crashing — but no synthetic-profile launch path in this
  repo exits on its own once ready, and no screenshot/capture tooling exists in this harness.
  Building either was judged too large for this pass. Do not conflate "doesn't crash" with
  "native acceptance passed" for this environment.
- **Tasks 8–11 confirmed still blocked**: no `docs/design/pioneer-reference.html` exists in this
  checkout (fresh clone; it was untracked before, as designed) and no visual-approval record
  exists anywhere in the repository. No UI-visual work was started. No meaningful backend-only
  prep remains for these tasks specifically — their own file lists are almost entirely
  renderer/Vue files, and every backend service they would consume was already built in Tasks 3–7.
- Independent cross-task review (paid/closed-period bypasses, partial writes, stale PDF sharing,
  duplicate income, destructive migration, linked restoration, cross-platform fallback): no new
  findings beyond the `assets:sell` gap above and what each task's own report already recorded.

```
$ xvfb-run -a npm test
91/91 passed

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0

$ npm run lint
50 problems (7 errors), all pre-existing in scripts/dev-audit* — 0 in any file this project's
Tasks 5–7 sessions touched
```

**Task 12: partially complete.** Backend integration, migration/rollback evidence, and
documentation are done. Native visual acceptance and the full UI propagation (Tasks 8–11) remain
explicitly incomplete, for the reasons recorded above — this redesign is not being called
finished while those remain open.

## Outstanding, tracked separately

- Native GUI screenshot/visual verification: blocked by the Task 0 environment limitation above.
  Now also covers Task 3's copy/open/reveal/export actions — same root cause, not re-diagnosed.
- Pre-existing repo-wide lint debt (54 errors / 679 prettier warnings outside this session's
  files): not addressed here; out of scope for Tasks 2–3.

## 2026-09-19 session — Tasks 8–11 (UI redesign) and a Task 12 correctness fix

**Visual approval, resolving the item above**: Leon had his design lead (ChatGPT) redesign
`docs/design/pioneer-reference.html` and explicitly reviewed and approved the result in chat
("Chatgpt is done! You can go on… implement the missing things"), committed as `44a91be`. Spot-
checked in a browser pane at 1440×900 (overview + income/invoice-detail split) — editorial, warm
sage/green palette, matches Leon's stated Notion-inspired/"explicitly not AI-looking" taste. This
unblocked Tasks 8–11's Vue propagation, which the design spec's own gate had held back.

**Tasks 8, 9, 10, 11 all complete**, each delegated to a background worker with an exhaustive,
file-scoped brief and independently re-verified afterward by the lead (re-run typecheck/test/
build/lint personally, not trusted from the worker's own report; read the highest-risk diffs —
token values against the mockup's real hex codes, the a11y fixes, the state-rollback logic, the
income-list merge/dedup logic, the expense edit-path field semantics — directly). Commits, in
order: `aa4b85e` (Task 8 — design tokens, `PageShell`/`RecordList`/`RecordDetail`, a11y pass),
`7198f5a` (Task 11 — overview/year-end on the shared reports, settings reorg, trash UI),
`714f5fe` (Task 9 — one-page invoice editor, PDF import, document actions, income list),
`c4d06b4` (Task 10 — one-page expense editor, private entries, unified on `saveExpense`),
`9153f50` (lead — batched `router.ts`/`Sidebar.vue` wiring for the routes Tasks 9/11 requested;
this surfaced and fixed a real SFC-compile bug in `DirectIncomePage.vue` that neither `vue-tsc`
nor the test suite had caught, since the file was never reachable in the Vite bundle graph until
routed).

Full combined regression after all four tasks + routing:

```
$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm test
154/154 passed

$ npm run build
main + preload + renderer all succeed, exit 0

$ npm run lint
44 problems (7 errors, 37 warnings) — same 7 pre-existing errors as every prior session's
baseline, all in scripts/dev-audit*, none in any file touched this session
```

**A real process hazard, encountered and recorded**: three background workers shared one working
tree (not isolated git worktrees). The lead's `git stash` used once to isolate Task 11 for
verification briefly affected Task 9's still-uncommitted files while Task 9 was actively writing.
No data was lost — Task 9 caught it, re-verified file contents, and safely re-committed — but the
lead ruled out any further stashing while a worker might still be writing, and verified later
tasks by reading commit diffs directly / running checks in the current tree instead.

**FAK Thurgau made a real Settings value**, closing an item Leon asked about directly this
session ("is this AHV? make it a parameter to change? in settings? + turn off entirely"):
`Settings.app.fak_enabled`/`fak_rate_percent`, validated 0–20% on save, wired into
`YearEndReport.secondaryEstimates.fak` (frozen at finalize time like every other year-end figure)
and a Settings UI section (Task 11). Still never guesses a rate — `available: false` with a clear
reason when disabled or unconfigured, same discipline as the pre-existing AHV estimate.

**A genuine Task 12 correctness gap found (by Task 11's own review) and fixed**, not just
flagged: `exports:yearEndPdf` always recomputed its headline figures live via
`computeYearEndFigures`, never reading the frozen `year_end_reports` payload a finalised year is
supposed to freeze. Under normal operation the two should always agree (period guards block every
write into a closed year), but nothing asserted that — so a future change to the calculation code
could silently make a "frozen" year's export disagree with what the app displays. Fixed with a
guard (`detectFrozenMismatches` in `src/main/ipc/exports.ts`, commit `1538e5c`): for a finalised
year, the export now refuses and throws a clear error on any mismatch between live and frozen
headline totals, rather than silently exporting contradictory numbers. Real RED/GREEN evidence
(broke the null/empty-array distinction the "nothing to compare" case depends on, watched the
right test fail, restored it, confirmed green) — 4 new tests, `tests/main/export-frozen-check.test.ts`.

**Sale-year depreciation documentation contradiction resolved** (lead ruling, not delegated,
Leon did not object when this was proposed in chat): `docs/SPEC.md` previously said "full annual
depreciation" for the sale year while the shipped, tested code has always applied a half-year
(Halbjahresregel) convention. Corrected the doc to match the code rather than the reverse — the
less disruptive direction, since the code is what real synthetic-fixture tests already cover.
Still not primary-source-verified (every relevant domain remained unreachable from this
environment across multiple sessions); flagged as such in the doc itself.

**Still genuinely open, not resolved this session:**
- **Native acceptance**: still blocked. Not re-diagnosed this session (same documented root cause
  as every prior session — no working Electron GUI launch path in this environment). Nothing
  above should be read as visual/native confirmation; every check this session was
  typecheck/build/test/code-review.
- FAK Thurgau's actual rate: still unconfigured by default (Leon has not yet supplied the number
  off his AK Thurgau statement) — the feature exists, the number doesn't yet.
- Sale-year depreciation: documentation now matches code, but neither has primary-source
  verification. If that ever becomes available, both may need to change together.
- A route/nav audit finding from Task 11: `/organisation` and `/settings?tab=stammdaten` now
  render identical components (correct — one implementation, not two), but remain two separate
  routes. Not fixed this session (would need a Task-9-adjacent router decision); recommended for
  a follow-up.
- `InvoiceTemplates.vue` placement: design spec asks for it "beside invoice creation"; it still
  lives at its own `/invoice-templates` route with a link added from Settings, not literally
  inline with the invoice editor. Noted by Task 11 as needing a Task-9-owned change it couldn't
  make within its own file boundary.

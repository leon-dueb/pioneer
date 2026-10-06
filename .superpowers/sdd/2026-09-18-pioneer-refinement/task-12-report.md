# Task 12 report — integration, migration rehearsal, documentation, final review (partial)

Scope actually completed this session: full regression re-run, one additional real period-guard
gap found and closed, documentation corrections, and a lint-scope fix. Native GUI acceptance and
the full Task 8–11 UI propagation remain out of reach/blocked for reasons recorded below and in
each task's own report — this is not a claim that the redesign is finished.

## Regression re-run

```
$ xvfb-run -a npm test
91/91 passed

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0 (~4.4s)
```

## Migration/rollback rehearsal

Not re-derived from scratch — the existing automated coverage from Tasks 1–2 already exercises
exactly what Task 12 asks for on a synthetic fixture: `tests/main/migrations.test.ts` upgrades a
genuine v1–v8 fixture through v9 and v10 with paid/open/deleted invoices, null-status legacy
expenses, historical assets, time-entry links and a legacy finalised snapshot, asserting IDs,
totals and attachments survive unchanged; a separate test forces v9's body to fail mid-transaction
and asserts a full rollback (schema, data, and `user_version` all revert). `tests/main/storage.test.ts`
proves committed WAL data survives a simulated crash and that a pre-migration backup manifest is
created. Re-ran both filters clean this session (`npm test -- --filter migrations`, `--filter
storage`, folded into the full suite above). Did not additionally hand-rehearse a full binary
swap/rollback (stop app, restore old binary + backed-up DB) — that specific manual choreography
requires an actual installed build and a second binary version, which is out of scope for an
automated session without a prior release to roll back to.

## One more real period-guard gap found and closed

Task 7 wired closed-year guards into every mutation service the plan named by file
(`expenses.ts`, `invoices.ts`, `invoice-items.ts`). Re-reading the design spec's exact wording
during this integration pass — "**Asset basis changes** that would alter closed-year depreciation
require reopening affected years" — surfaced one more: `assets:sell` (in `src/main/ipc/assets.ts`,
not yet extracted into its own service) had no period guard at all. Selling an asset changes both
the sale year (new income transaction) and retroactively affects depreciation computed back to the
asset's purchase year, so both must be open. Added `assertYearOpen` for both. **Not covered by an
automated test**: `assets:sell`'s logic lives inline in an `ipcMain.handle` callback rather than an
injectable service the way `expenses.ts`/`invoices.ts` do, so it can't be exercised the way this
project's other guard tests are (constructing a service against a temp DB) without either
extracting it into a service first (out of scope for this pass — a real refactor, not a guard
addition) or standing up `ipcMain`/`ipcRenderer` test plumbing nothing else in this suite uses.
Verified by code review against the exact tested pattern in `expenses.ts`/`invoices.ts` instead;
flagged here as a real, known test-coverage gap rather than silently claiming it as tested.

## An eslint-scope bug fixed along the way, not previously noticed

Running `npm run lint` for this task's baseline check returned **14,706 problems** — a huge jump
from Task 2's documented baseline of 733. Not a real regression: `eslint.config.mjs`'s `ignores`
list never excluded `.test-out/` (the esbuild-bundled test runner artifact,
`.test-out/main-runner.cjs`), and that single generated, minified file now dominates the lint
output as the test suite has grown across Tasks 3–7. Added `**/.test-out` to the ignores list —
brings the real, meaningful lint count down to 50 problems (7 errors), all of them in
`scripts/dev-audit-fixture.cjs`/`scripts/dev-audit.mjs`, pre-existing and outside every file this
whole session touched (confirmed by grep). This is a one-line, zero-risk fix that makes `npm run
lint` actually useful again for a real signal going forward; verified the full suite/typecheck/
build still pass after the change.

**Self-correction recorded honestly**: while investigating this, an earlier `npx eslint --fix`
invocation in this same session was accidentally given a bad second path argument that resolved
outside the intended single target file, and ran across a much broader set of pre-existing files
than intended (though, checked immediately: nothing outside the repository itself was touched,
and the changes were all reformatting, not logic — `git status`/`git diff` confirmed this before
any commit). Reverted every one of those unintended files with `git checkout --` before committing
anything, keeping only the actually-intended change.

## Documentation corrected to match actual delivered behaviour

- `docs/ARCHITECTURE.md`: added a "Main-process services" section documenting the real
  `src/main/services/*.ts` files from Tasks 3–7 (previously undocumented); corrected the
  `Transaction`/`Invoice`/`Asset` type stubs, which were stale from before this refinement
  (missing `document_date`/`payment_status`/`payment_date_inferred`, `source`/`content_revision`,
  `purchase_transaction_id`); added a note that the illustrative single-file migration example
  predates the real `migrations.ts` system.
- `docs/SPEC.md`: corrected the invoice-deletion scope (was documented as draft/cancelled only;
  Task 6 widened it to any status except paid, since only a paid invoice needs an explicit
  reversal first) and documented the transaction-delete/restore invoice-status cascade symmetry
  Task 6 added. **Flagged, not silently resolved**: SPEC.md's line "Sale year: full annual
  depreciation" directly contradicts the actual `depreciation.ts` implementation (half-year
  convention) — this is precisely the "documented sale-year depreciation contradiction" the design
  spec asked Task 7 to resolve against Thurgau guidance, and Task 7's report already recorded why
  that couldn't be done (every primary-source domain blocked by this environment's egress policy).
  Added an explicit note in SPEC.md itself rather than silently picking a side or leaving the
  contradiction undocumented.
- `CHANGELOG.md`: added an `[Unreleased]` entry for the backend work delivered (Tasks 4–7),
  explicitly marked "(backend, no UI yet)" so it doesn't imply a finished user-facing feature.

## Native acceptance — still blocked, new evidence recorded

This session runs in a different host than every prior task's documented blocker (Linux
container as root, not macOS): the _specific_ documented failure ("SIGABRT in
`_RegisterApplication`/`NSApplication`") does not apply here and was not re-diagnosed, per the
standing instruction not to loop on this. What was checked instead: launching the built
`out/main/index.js` directly under `xvfb-run` with `--no-sandbox` does **not** crash in this
environment (exit 0, only harmless `dbus`/`dconf` warnings expected in any headless container) —
a materially different result from the macOS host. However, this proves only that the process
doesn't abort; it does not constitute native acceptance. There is no synthetic-profile Electron
launch path in this repo that exits on its own once ready (the closest, `scripts/dev-audit.mjs`,
shells out to `npm run dev` and just inherits stdio until killed), and there is no screenshot/
visual-capture tooling in this harness — building either is a real, non-trivial addition, not a
quick check, so it was not attempted in this pass. **Status: still blocked, for a different and
now-recorded reason** (no acceptance tooling exists in this headless environment, not a process
crash) — do not re-report the old macOS SIGABRT for this environment; do not claim visual/native
acceptance passed.

## Tasks 8–11 — confirmed still blocked on visual approval

Checked again for this task: no `docs/design/pioneer-reference.html` exists in this checkout (it
was untracked in the prior session and this is a fresh clone, so nothing carried over — this is
expected, not a loss, per the plan's own design), and no record of Leon's visual approval exists
anywhere in the repository (`git log --all`, every doc file, `CHANGELOG.md`, `README.md` — none
mention an approval). Per the explicit resumed-session instruction, UI-visual work for Tasks 8–11
was not started. There is no meaningful "backend-only prep" left for these tasks specifically:
their file lists are almost entirely renderer/Vue files, and every backend service they would
consume (documents, invoices, income-import, expenses, trash, reports) was already built and
tested in Tasks 3–7.

## Independent review — cross-task, this pass

Re-read Tasks 5, 6, 7's diffs together (not just each in isolation) specifically for: paid/closed-
period bypasses, partial writes, stale PDF sharing, duplicate income, destructive migration,
linked restoration, and cross-platform fallback behaviour.

- **Paid/closed-period bypasses**: covered above (the `assets:sell` gap, now closed). No other
  gap found — `saveExpense`/`recordPayment`/`undoPayment`, `saveInvoice`/`markPaid`/`undoPayment`,
  invoice-item create/update/delete, and now `assets:sell` all guard the correct year for their
  own effect.
- **Partial writes**: every service change reviewed wraps its DB writes in `db.transaction()`
  (trash's cascading deletes, expenses' asset+transaction insert, reports' finalize/supersede).
- **Stale PDF sharing / duplicate income**: unchanged by Tasks 5–7; already covered by Task 3/4's
  own review (documents.ts staging, income-import.ts's hash-based dedup) — re-read, no new gap.
- **Destructive migration**: no new migration in Tasks 5–7 (schema 10 was Task 5's, already
  reviewed in that task's own report and covered by `migrations.test.ts`'s v10 test).
- **Linked restoration**: Task 6's own review (time-entry stealing, independently-deleted items,
  missing customer, closed years) plus this task's `assets:sell` addition close the remaining gap
  that touches restoration indirectly (an asset's depreciation history).
- **Cross-platform fallback**: the only cross-platform-sensitive change this session made was the
  test-harness's `--no-sandbox`-when-root fix (Task 5), which is additive and platform-gated
  (`process.platform !== 'win32'`), leaving the existing macOS SIGABRT fallback untouched.

No new findings beyond what's already recorded in each task's own report.

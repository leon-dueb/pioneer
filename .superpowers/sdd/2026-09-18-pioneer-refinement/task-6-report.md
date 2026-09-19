# Task 6 report — persistent trash and explicit reversal

Test-first throughout: `tests/main/trash.test.ts` was written against the not-yet-existing
`createTrashService` export, run to confirm it failed to import/compile, then the service was
implemented. One deliberate additional RED/GREEN cycle was run on the highest-risk invariant
(never stealing a re-billed time entry back on invoice restore): removing the
`entry.billed_invoice_id === null` guard in `restoreInvoice` made
`trash: restoring an invoice does not steal a time entry re-billed onto a different invoice` fail
with `1 !== 2` (the entry's `billed_invoice_id` reverted to the restored invoice instead of
staying on the invoice it was re-billed to) — confirmed for the right reason, then reverted.

## What was built

- **`src/main/services/trash.ts`** (new) — `createTrashService({db, folder})` returning
  `list()`, `restore(batchId)`, and one `delete*` function per domain (`deleteInvoice`,
  `deleteTransaction`, `deleteAsset`, `deleteCustomer`, `deleteTimeEntry`, `deleteTemplate`).
  Each delete function computes and records exactly the children/links it itself affects into a
  `deletion_batches` row (schema already existed from Task 2), soft-deletes in one
  `db.transaction()`, and returns `{batchId}`. Each kind has a matching `restore*` function that
  validates every conflict (still-deleted, parent exists, year not closed, re-linked elsewhere)
  *before* writing anything, so a blocked restore changes nothing.
- **`src/main/ipc/trash.ts`** (new) — thin `trash:list`/`trash:restore` handlers; the preload
  bridge for both already existed (Task 2 scaffolded it ahead of this task).
- **Six domain delete handlers modified** to delegate to the trash service instead of a bare
  `UPDATE ... SET deleted_at`: `invoices.ts`, `transactions.ts`, `assets.ts`, `customers.ts`,
  `time-tracking.ts`, `invoice-templates.ts`. All now return `{batchId: string}` (added
  `DeleteResult` to `shared/contracts.ts`); preload `index.d.ts` widened to match. Renderer call
  sites all just `await` these calls without using the result, so this is a non-breaking contract
  widening (verified by grep before making the change, then by `npm run typecheck:web`).
- **`assets.softDelete`'s pre-existing invoice-status-flip logic was preserved, not deleted**,
  moved into `deleteTransaction`/`restoreTransaction` with its exact inverse added for restore
  (an invoice reverted from paid to sent when its income transaction is deleted now flips back to
  paid if that same transaction is restored and its total is covered again).
- **A real, independent bug fixed while in this file**: `invoiceTemplates:list`/`get`/`apply`
  (`readTemplateFromPath`) used to call `writeFileSync` on every read whenever the file parsed
  successfully — including a template that was already current — silently bumping its
  `updatedAt` and rewriting the file on a plain list view. Matches the plan's explicit line under
  Task 6: "Reads no longer rewrite valid templates; schema upgrades run explicitly and preserve
  originals." Fixed: `readTemplateFromPath` now only migrates in memory for the returned value
  and never writes to disk; `migrateTemplateToV1`'s already-v1 branch also stopped stamping a
  fresh `updatedAt` on every read (`typeof raw.updatedAt === 'string' ? raw.updatedAt :
  toIsoNow()`), so an unedited template no longer appears edited just because someone opened the
  list. Actual migration-with-rewrite still only happens through an explicit `create`/`update`.

## Specific design decisions, and why

- **A paid invoice cannot be deleted at all** (existing pre-Task-6 restriction, kept): matches
  "Do not automatically undo payment when deleting a paid invoice: require payment reversal
  first." Draft/sent/cancelled invoices can now all be trashed (the pre-existing code had
  additionally blocked `sent`, which would have made Papierkorb useless for an open unpaid
  invoice someone wants to withdraw — widened intentionally, confirmed safe since nothing in the
  spec restricts deleting an unpaid sent invoice, only a paid one).
- **A capital-expenditure transaction and its linked asset are one acquisition**: deleting the
  purchase transaction cascades to trash the asset in the same batch (an "acquisition reversal");
  conversely, `assets:softDelete` on an asset whose `purchase_transaction_id` still points at an
  active transaction is rejected outright, directing the user to delete the purchase instead —
  this is the plan's literal instruction: "distinguish hiding the asset from reversing an
  acquisition; prevent deletion that leaves an inconsistent purchase/report effect." A historical
  asset (no linked transaction) still deletes as a simple standalone row.
- **Time-entry re-linking on invoice restore is best-effort per entry, not a whole-batch
  blocker**: an entry that was independently deleted, or re-billed onto a different invoice while
  the original invoice sat in trash, is left exactly as-is; the invoice and its own items still
  restore normally. Directly matches "Re-link time entries only if still unbilled; do not steal
  links from another invoice," tested by
  `trash: restoring an invoice does not steal a time entry re-billed onto a different invoice`.
- **Closed-year guard**: no `period-guards.ts` exists yet (that module is Task 7's own
  deliverable). Added a narrow local `isYearClosed(db, year)` helper directly in `trash.ts`
  (checks for an active, non-superseded `year_end_reports` row for that year) so Task 6's own
  explicit checklist item ("closed years" is named in the plan's own test list for this task) is
  covered now rather than left undone waiting on Task 7. Recorded here explicitly, not hidden:
  Task 7 should fold this same check into its general `period-guards.ts` rather than duplicate
  the logic, once that module exists.
- **Legacy (pre-Task-6) soft-deleted rows**: rows with `deleted_at` set but no matching
  `deletion_batches` row (everything soft-deleted before this task existed) are surfaced in
  `list()` with `legacy: true` (new optional field added to the shared `TrashItem` contract) using
  a synthetic `legacy:<kind>:<id>` batch id, and restore only ever clears that single row's own
  `deleted_at` — it never reconstructs invoice items or a lost `billed_invoice_id` link, matching
  "Preserve legacy deleted DB records as a separate 'older deleted items' list where restoration
  is safely inferable... do not reconstruct lost template files or time links." A legacy invoice
  delete is listed but its restore is explicitly refused with a stated reason (its children are
  unknown), rather than silently reconstructing or silently deleting anything.
- **Template trash is file-based, not a DB row**: deleted templates move byte-for-byte (no
  JSON re-serialization) into `.app/trash/templates/<batchId>.json`; restore refuses to overwrite
  a same-named template created in the meantime, leaving the trashed backup intact rather than
  losing either version.

## Verification

```
$ xvfb-run -a npm test
72/72 passed   (57 prior + 15 new trash.test.ts cases)

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0 (~4s)

$ npx eslint <every file this task touched>
0 errors, 0 warnings
```

## Not done / deferred, explicitly

- No renderer `Papierkorb` screen — that is Task 11's deliverable per the plan's own file list
  (Task 6's files are backend-only: services/ipc/domain handlers). The `trash:list`/`trash:restore`
  IPC surface is ready for it.
- `isYearClosed` duplication with Task 7's forthcoming `period-guards.ts`, noted above.
- Did not add a closed-year guard to `assets:sell` (asset sale) or to invoice-item-level edits —
  those are explicitly Task 7's "add period guards to all mutation services" checklist item, not
  Task 6's.

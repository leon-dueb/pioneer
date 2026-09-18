# Task 2 report — shared contracts and schema 9

## Result

Added schema migration 9 and the shared financial request/response contracts needed by Tasks 3–7. Existing IDs, amounts, dates, PDF paths, soft-deleted rows, invoice/payment links, and finalised snapshots remain in place. No real bookkeeping folder was accessed.

## Migration

- `invoices`: source, external reference/hash, content revision, and pending/current PDF revision metadata.
- `transactions`: document date, due date, and inferred-payment-date marker. The migration copies each legacy `date` to `document_date`; it maps null payment status to `paid` and marks null/paid legacy rows as inferred. It does not create a payment date or alter legacy `overdue`.
- `deletion_batches` holds one payload per deletion operation for the exact affected IDs/links.
- `year_end_reports` stores revisioned frozen payloads with one active row per year. Existing `year_end_snapshots` are untouched and no historical report is reconstructed.
- Every step, including version 9, is inside the existing SQLite transaction wrapper. The narrowly scoped `beforeStep` hook exists solely to exercise injected-failure rollback in the migration harness.

## Contracts and validation

- Added `src/shared/contracts.ts` for invoice/import/expense/payment/PDF/trash/report contracts and explicit duplicate/restore result unions.
- Extended stored entity types with the migrated columns.
- Added reusable main-process validators for positive IDs, ISO calendar dates, finite positive amounts, BUP, invoice source, payment input, and import CHF confirmation. Imported income does not validate or require QR address data.
- Declared the future document, invoice, expense/payment, trash, and report bridge APIs without implementing their services. Existing routes remain available for current consumers.
- Customer creation now returns the `Customer` entity that the bridge has always declared. Transaction writes now reject unsupported `open`; it remains in the UI-facing legacy `PaymentStatus` union until its renderer owner replaces the display/editor path.

## TDD evidence

The initial focused test run was red because the new contract module did not exist. A second red run proved the new invoice-validator export was absent. Both were then implemented minimally. The migration tests use actual SQLite databases and assert exact literal legacy rows, run migration 9 twice, and inject a version-9 failure to prove rollback.

## Verification

```
npm test -- --filter migrations  # 5/5 passed
npm run typecheck                # node tsc and vue-tsc passed
git diff --check                 # passed
```

## Self-review and concerns

- Confirmed migration 9 does not rebuild `transactions`, so its existing CHECK accepts all existing frontend statuses (`paid`, `to_pay`, `overdue`) while writes reject `open` before SQLite.
- The current renderer still offers the display-only `open` quick-status path. That is an intentional cross-owner follow-up for Task 5/UI: it will now receive a translated main-process rejection instead of attempting an incompatible SQLite write.
- `markPaid` has temporary bridge overloads for its legacy amount/account payload and the planned `PaymentInput`. Task 4 must switch the implementation and renderer to the planned `markPaid(id, PaymentInput)` signature in one coordinated change.
- The untracked `docs/design/` directory predates this task and was deliberately excluded.

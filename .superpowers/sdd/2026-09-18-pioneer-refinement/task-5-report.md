# Task 5 report — expense/payment semantics and equipment purchase

Status at the start of this session: commit `55a6b61` ("feat: atomic expense service, payment
commands, and equipment purchase (Task 5)") was already committed and pushed to
`codex/pioneer-refinement` by the prior session, on top of `e3b136a` (schema 10,
`assets.purchase_transaction_id`). No `task-5-report.md` had survived (it is gitignored except
for force-added reports, and this one was never force-added), so this session's job was to
verify the existing implementation critically rather than write it from scratch, per the
resumed-session instructions.

## Environment note (this session only)

This session runs in a Linux container as root, not the prior session's macOS host. `npm test`
initially failed outright (`Running as root without --no-sandbox is not supported`), before even
reaching the previously-documented macOS Electron-GUI-abort limitation. Fixed narrowly in
`scripts/test-main.mjs`: pass `--no-sandbox` to the Electron binary when running as root/non-Windows,
so the real `app` module (and anything depending on it, e.g. `electron-store`) keeps working
instead of dropping into the `ELECTRON_RUN_AS_NODE` fallback (which has no `app` object at all and
would break `stores.ts`'s module-level `Store` construction). Combined with `xvfb-run -a` (already
the documented Linux CI convention in `.github/workflows/ci.yml` and the plan's own test-setup
section), the full native-Electron test harness now runs cleanly as root. The pre-existing macOS
SIGABRT fallback branch is untouched. This is an environment portability fix, not a change to any
tested behaviour.

## Critical review against the plan's Task 5 section and the resumed-session checklist

All five specifically-flagged checks were verified by reading `src/main/services/expenses.ts` and
`src/main/ipc/transactions.ts` line-by-line, then confirmed by the test suite:

**(a) Capital expenditure vs. deductible expense.** `saveExpense`'s create path sets
`type = input.asset ? 'capital_expenditure' : 'expense'`; when `type === 'capital_expenditure'`,
`category_name` stays `NULL` and `is_deductible` is forced to `0` — it is never looked up as a
deductible category. Confirmed by
`expenses: saveExpense with a linked asset creates the capital_expenditure transaction and the
asset row atomically, and it never doubles as a deductible expense`.

**(b) `recordPayment` preserves `document_date` exactly.** Its `UPDATE` statement only sets
`payment_status`, `date`, `account_name`, `account_type`, `payment_date_inferred` — `document_date`
never appears in that statement. Confirmed by the plan's own literal test case, present verbatim:
`expenses: recordPayment: paying next year retains the original bill date` (bill dated
2026-12-20, paid 2027-01-05 privately; asserts `document_date` unchanged, `date` is the payment
date, `account_type` is `'private'`).

**(c) `undoPayment` restores unpaid state without inventing a due date.** Its `UPDATE` sets
`date = document_date` (never a new value), clears `account_name`/`account_type` to `NULL`, and
never touches `due_date` at all — so a previously-unset due date stays unset and a previously-set
one is left alone. Confirmed by
`expenses: recordPayment then undoPayment returns the row to its original unpaid shape`.

**(d) Equipment-purchase atomicity.** The `transactions` insert and (when `input.asset` is given)
the `assets` insert both happen inside the same `db.transaction((): Transaction => { ... })`
closure — one native SQLite transaction, not two sequential statements. Confirmed by
`expenses: saveExpense with an asset rolls back both rows atomically when the asset leg fails
validation`, which forces `assertPositiveIntegerUsefulLife` to throw after the transaction row
insert already ran, and asserts neither the transaction nor any asset row survives.

**(e) Renderer retirement of the bare status mutation.** Both
`src/renderer/src/composables/useTransactionStatusQuickEdit.ts` and
`src/renderer/src/components/transactions/TransactionDetailPanel.vue` route the `paid` transition
through `window.api.transactions.recordPayment` (today's date, resolved default business account)
and any transition away from `'paid'` through `window.api.transactions.undoPayment`; only
transitions between the other status values still use the generic `.update()` call. This is
backstopped in the main process too, independent of the renderer: `transactions:update`'s IPC
handler explicitly rejects a bare `payment_status: 'paid'` mutation (`'Use
transactions.recordPayment to mark an expense paid'`) unless the row is already paid, so no
renderer regression could silently reopen the bypass.

Also checked, not flagged but load-bearing: the `assets` insert writes only the new
`purchase_transaction_id` column (schema 10), never the pre-existing `transaction_id` column,
which remains exclusively written by `assets:sell` in `src/main/ipc/assets.ts` for the sale
transaction — grep-confirmed no overlap between the two write sites.

**Nothing was found wrong.** No code changes to `expenses.ts`, `transactions.ts` IPC, or the two
renderer files were needed; the prior session's implementation and its 18 tests hold up under
this adversarial re-read.

## Verification run (this session, after the harness fix)

```
$ xvfb-run -a npm test
57/57 passed
```

(38 from Tasks 0–4 plus the 18 Task-5 `expenses.test.ts` cases plus 1 new Task-4/10 migration
case already on `origin/codex/pioneer-refinement` — see `migrations v10 adds
assets.purchase_transaction_id without disturbing the existing sale-transaction link`.)

```
$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0 (4.4s this run)

$ npx eslint --fix scripts/test-main.mjs   # only file this session touched
0 errors, 0 warnings after --fix
```

## Task 5: complete, verified

Both the December/January payment-date-retention scenario and the equipment-purchase atomicity
scenario — the two the resumed-session brief called out by name as the literal plan test cases —
are present and passing exactly as specified. Proceeding to Task 6.

# Task 7 report — shared financial projections and reproducible year-end

Test-first throughout: `reports.test.ts`, `period-guards.test.ts` and `ahv-rates.test.ts` were
written against not-yet-existing exports, confirmed failing to compile, then implemented. Two
deliberate additional RED/GREEN cycles proved real bugs rather than just writing tests that
happened to pass against whatever code existed: the `is_deductible` filter fix in
`privateDepositsImplicit` (below) reproduced a genuine `300 !== 0` failure when removed, and the
period-guard wiring in expenses/invoices was verified end-to-end (not just the isolated
`period-guards.ts` unit) via two integration tests that seed a closed year and assert both the
rejection and the December→January exception.

## Primary-source verification — genuine environment blocker, reported rather than worked around

Before touching any tax arithmetic, I tried to reach the required primary sources directly via
`WebFetch`: `ahv-iv.ch`, `estv.admin.ch`, `estv2.admin.ch`, `steuerverwaltung.tg.ch`,
`steuerpraxis.tg.ch`, and `svztg.ch` — **every one of these was refused outright by this session's
network egress policy** (`EGRESS_BLOCKED`, not a certificate or tool-config issue; confirmed via
`curl $HTTPS_PROXY/__agentproxy/status` and the proxy's own README, which says to report a blocked
host rather than retry or route around it). This is a genuine environment limitation, not a
shortcut — I could not fetch a single one of the documents the plan names as required reading.

`WebSearch` (a different, non-proxied tool) still returned real, dated content, so I used it as a
secondary-source cross-check instead, with the limitation stated plainly wherever it matters:

- **AHV self-employed sliding scale (2026):** independently corroborated by several sources that
  quote the Merkblatt 2.02 numbers verbatim (ak-bs.ch, svasg.ch, pfeffersack.ch's dated-2026
  calculator, gmtc.ch's 2026 Kennzahlen page): floor CHF 10'100, ceiling CHF 60'500, rate 5.371%
  to 10.0%, minimum contribution CHF 530. These happen to match this app's pre-existing
  `AHVTab.vue` hardcoded values exactly — implemented as a named, year-scoped table in the new
  `src/main/lib/ahv-rates.ts` (`estimateAhvSelfEmployed`), valid for 2026 only; any other year
  returns an explicit `{available: false, reason: ...}` rather than reusing 2026's numbers.
- **FAK Thurgau:** genuinely **could not be resolved**. Two candidate figures conflict: the
  Sozialversicherungszentrum Thurgau's own news headline ("Beitragssätze der Familienausgleichskasse
  werden per 01.01.2026 gesenkt") states **1.4%** for 2026, down from 1.5% — but a PDF rate sheet
  from a differently-numbered fund ("FAK 89", via ak-banken.ch) shows a rising trend reaching
  **1.30%**, which happens to match this app's pre-existing hardcoded 1.3% figure, without clear
  evidence it is actually the same canton-run fund a Thurgau sole proprietor pays into. Given real
  money is at stake and the two numbers disagree in both magnitude and direction of change,
  `estimateFakThurgau` in `ahv-rates.ts` returns `unavailable` for every year, with both candidate
  figures and their sources recorded in the module's doc comment. **This is exactly the "genuine
  ambiguity" the task instructions call for stopping on rather than guessing — flagging it here
  for Leon/a future session with primary-source access, not silently keeping the old 1.3%.**
- **Thurgau sale-year depreciation convention:** `src/main/lib/depreciation.ts`'s existing
  half-year-of-sale rule (`thisYear = min(annualDepreciation / 2, remainingBase)`) was **not
  changed**. Web search on general Swiss accounting practice suggests pro-rata-to-sale-date is the
  more common convention, but returned no quotable primary-source text on the specific Thurgau
  Steuerpraxis (StP 30 Nr. 6) or ESTV Merkblatt A/1995 rule for a sale mid-year, and I could not
  fetch either document directly (blocked, as above). Per the task's own explicit instruction —
  "do not... silently copy [the] existing half-year-of-sale convention without checking whether it
  is actually correct" — the correct action given I could not check it is to leave it exactly as
  is and say so, not guess a replacement. **Open item for Leon:** confirm the sale-year rule
  against StP 30 Nr. 6 / Merkblatt A/1995 directly; `calculateDepreciation`'s call sites did not
  change in this task either way.

## What was built

- **`src/main/services/period-guards.ts`** (new) — `isYearClosed`/`assertYearOpen`/`yearOf`, the
  one rule ("a year with an active, non-superseded `year_end_reports` row is closed") shared by
  every mutation path. `src/main/services/trash.ts` (Task 6) now imports this instead of its own
  local copy, removing the duplication flagged in the Task 6 report.
- **Period guards wired into every mutation service the plan names**: `expenses.ts`
  (`saveExpense` create/update, `recordPayment`, `undoPayment`), `invoices.ts` (`saveInvoice`
  create/update, `markPaid`, `undoPayment`), and `invoice-items.ts` (create/update/delete, via
  `assertInvoiceItemsEditable`). Every guard evaluates the *correct* year for its effect, not
  reflexively "the visible active year": an edit checks both the row's current document year and
  a changing new one; a payment/undo checks only the payment's own year, never the document year —
  so a closed December bill or invoice can still legitimately receive a January payment (the
  plan's own literal acceptance line), while trying to edit its amount or create a new row dated
  into the closed year is rejected. Two integration tests (`expenses.test.ts`,
  `invoice-service.test.ts`) prove this exact interaction, not just the isolated guard function.
- **`src/main/services/reports.ts`** (new) — the "one calculation service":
  - `buildOverviewReport(db, year)`: paid income/expense in integer Rappen from `date`
    (payment date if paid, document date if still open — Task 5's own semantics), excluding
    private transfers entirely; open invoices/expenses listed separately, not year-scoped (an old
    open item stays visible regardless of its own document year, matching the spec: "outstanding
    items from older document years if still open... cash totals remain selected-year only").
  - `computeYearEndFigures(db, year, manualInputs)`: the Formular 14 profit chain, **ported
    verbatim from `YearEndPage.vue`'s existing computed chain** (which was already the working,
    presumably-reviewed formula) rather than re-derived from scratch — money-correctness risk is
    lower porting a working formula into one place than inventing a new one.
  - **A real bug found and fixed while porting**: `exports.ts`'s independent reimplementation of
    this same formula had silently drifted from the Vue version — its `privateDepositsImplicit`
    was missing the `is_deductible === 1` filter the UI applies. Concretely: a business expense
    paid from the private account under a **non-deductible** category (the app ships exactly one,
    `"Steuern/AHV"`, in `stores.ts`'s `DEFAULT_CATEGORIES`) would silently inflate the *exported
    PDF's* private-contributions figure without ever showing up that way in the app itself —
    Leon's own year-end PDF and the app screen would disagree on a real, plausible transaction.
    Fixed in the one new shared function; `exports.ts` now calls it instead of keeping its own
    copy. Verified with a real RED/GREEN cycle (removing the filter reproduces `300 !== 0`).
  - `buildYearEndReport`/`finalizeYearEndReport`/`unfinalizeYearEndReport`: read/freeze/reopen
    against the `year_end_reports` table (schema already existed from Task 2). Finalizing marks
    any current active row superseded (never deleted) and inserts a new incrementing revision;
    reading a closed year returns the exact frozen JSON payload, immune to later data changes;
    unfinalizing supersedes without inserting a new revision, matching "unfinalize(year):
    Promise<void>" and "keep the previous payload as an archived version."
- **New `reports:overview`/`reports:yearEnd` IPC handlers** (in `year-end.ts`, per the plan's own
  file list) — the preload bridge for `api.reports.overview`/`api.reports.yearEnd` already existed
  from Task 2's scaffolding, with no channel-name mismatch.
- **`yearEnd:finalize`/`yearEnd:unfinalize` (the legacy, currently-UI-consumed channels) now also
  call `finalizeYearEndReport`/`unfinalizeYearEndReport`** alongside their existing
  `year_end_snapshots` logic, so `isYearClosed()` starts reflecting real finalisations
  immediately, without changing either channel's existing return shape or breaking the current
  (untouched-in-this-task) `YearEndPage.vue`.

## A deliberate scope decision, stated plainly

The plan's literal Task 7 interface line reads `api.yearEnd.finalize(year): Promise<YearEndReport>`
— i.e., it eventually wants the *existing* `yearEnd:finalize` channel itself to return the new
report shape. I did not make that specific change: `YearEndPage.vue` and its child tabs
(`AHVTab.vue`, `Formular14Tab.vue`, etc.) are not in Task 7's file list — they are Task 11's
("Build year-end review/summary/export around `YearEndReport`") — and they still consume
`YearEndSnapshot`'s shape today. Renaming the channel's return type now, with no UI update in the
same change, would either lie about the contract or break the one working year-end screen the app
has, for no compensating benefit until Task 11 actually wires the UI to the new shape. This is
exactly a "plan and actual code contradict each other" case per the task instructions: resolved by
building the new system additively (new `reports:*` channels, `year_end_reports` populated
starting now) and leaving the legacy channel's contract alone until its UI is ready to change with
it, rather than breaking something to match the plan's aspirational final naming early.

## Verification

```
$ xvfb-run -a npm test
91/91 passed (72 prior + 6 ahv-rates + 4 period-guards + 9 reports = 19 new tests)

$ npm run typecheck
typecheck:node exit 0
typecheck:web (vue-tsc) exit 0

$ npm run build
main + preload + renderer all succeed, exit 0 (~4.4s)

$ npx eslint <every file this task touched, plus --fix>
0 errors, 0 warnings
```

## Not done / deferred, explicitly

- `YearEndPage.vue`/`AHVTab.vue`/`Formular14Tab.vue` etc. still compute their own duplicate
  figures client-side — untouched, per the scope decision above; Task 11 replaces them with the
  new `reports:*`/`year_end_reports` APIs.
- `exports:excel` was not touched — it already only dumps raw rows, no aggregate formula to
  unify there.
- FAK Thurgau rate and the sale-year depreciation convention remain explicitly unresolved pending
  primary-source access — see above. Do not silently pick either FAK candidate number, and do not
  change `depreciation.ts`'s sale-year formula, until someone with unblocked access (or Leon's own
  AK Thurgau paperwork) can confirm one.

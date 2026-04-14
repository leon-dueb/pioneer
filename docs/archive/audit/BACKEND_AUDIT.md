# Pioneer v1 — Backend Audit

**Date:** 2026-03-19
**Scope:** Code quality, error handling, business logic correctness, code duplication

---

## Summary

The backend is well-structured with clean separation (IPC handlers, DB layer, lib utilities). Business logic for invoices, transactions, and year-end is **correct per spec**. The main issues are **code duplication** (depreciation calculated in 3 places with subtle differences) and **inconsistent error handling**.

| Issue | Severity | Impact |
|-------|----------|--------|
| Depreciation logic inconsistency | High | Incorrect book values for sold assets in asset list |
| Code duplication (5 areas) | Medium | Maintenance burden, divergence risk |
| Error handling inconsistency | Low | Poor error UX, no structured errors |

---

## 1. Code Duplication

### 1.1 `recalculateInvoiceTotal` — Identical in Two Files

**Locations:**
- `src/main/ipc/invoices.ts:72-88`
- `src/main/ipc/invoice-items.ts:5-21`

These are byte-for-byte identical. Both query `SUM(quantity * unit_price)` and update `invoices.total`.

**Fix:** Extract to `src/main/lib/invoice-utils.ts` and import in both handlers.

### 1.2 `calcDepreciation` — Three Implementations with Differences

**Location 1:** `src/main/db.ts:201-251` — `calcDepreciation()`
- Used by: `assets:list`, `assets:get`
- **Does NOT handle sold assets** — continues calculating depreciation after sale year
- Returns: `{ depreciableBase, annualDepreciation, thisYear, bookValue }`

**Location 2:** `src/main/ipc/exports.ts:84-129` — `calculateDepreciationForYear()`
- Used by: year-end PDF export, Excel export
- **DOES handle sold assets** — stops depreciation after sale year (correct behavior)
- Returns: `{ depreciableBase, annualDepreciation, priorTotal, thisYear, bookValue }`
- Also returns `priorTotal` field (not in db.ts version)

**Location 3:** `src/renderer/src/views/YearEnd.vue` — inline `calcDepreciationForYear()`
- Used by: year-end UI display
- Handles sold assets correctly (matches exports.ts)
- Runs in renderer process (duplicates main-process logic)

**Bug:** The `db.ts` version is used for the asset list view. If an asset was sold in 2024, and you're viewing year 2026, it will still show depreciation for 2026 — which is incorrect. The exports.ts version correctly shows 0.

**Fix:** Create a single `calculateDepreciation()` function in `src/main/lib/depreciation.ts` that:
1. Accepts asset status and sold_at as parameters
2. Stops depreciation after sale year (matching exports.ts behavior)
3. Returns `priorTotal` in addition to existing fields
4. Is imported by db.ts (for asset list), exports.ts (for PDF/Excel), and exposed via IPC for the renderer

### 1.3 `getSnapshot` / `computeReceivables` — Duplicated in Two IPC Modules

**Locations:**
- `src/main/ipc/year-end.ts:9-34` — `getSnapshot()`, `computeReceivables()`
- `src/main/ipc/exports.ts:213-238` — `getSnapshot()`, `computeReceivablesByYearEnd()`

Identical SQL logic, different function names.

**Fix:** Extract to `src/main/lib/year-end-utils.ts`.

### 1.4 Frontend Utility Duplication

**`formatCurrency`** — Defined identically in:
- `src/renderer/src/views/Dashboard.vue`
- `src/renderer/src/views/Transactions.vue`
- `src/renderer/src/views/Invoices.vue`
- `src/renderer/src/views/YearEnd.vue`
- `src/main/ipc/exports.ts`

**`formatDate`** — Similar duplication across views.

**Transaction type labels** — Duplicated in Dashboard.vue and Transactions.vue.

**Fix:** Create `src/renderer/src/lib/formatters.ts` for frontend utilities and `src/main/lib/formatters.ts` for backend.

### 1.5 Feedback Banner Pattern

Every view reimplements a success/error feedback pattern with:
```typescript
const feedback = ref<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)
function setFeedback(type, message) { ... }
```

**Fix:** Create `src/renderer/src/composables/useFeedback.ts` composable + Toast component.

---

## 2. Business Logic Correctness

### 2.1 Invoice Workflow — CORRECT

The invoice state machine matches the spec exactly:

**`allowedTransitions`** (`invoices.ts:23-28`):
```
draft → [sent, cancelled]
sent → [paid, cancelled]
paid → [] (immutable)
cancelled → [] (immutable)
```

**"Als bezahlt markieren"** (`invoices.ts:290-380`):
- Creates income transaction with `invoice_id` FK
- Validates `payment.amount >= invoice.total`
- Checks no existing payment transactions
- Wraps in `db.transaction()` — atomic

**"Zahlung ruckgangig"** (`invoices.ts:382-406`):
- Soft-deletes all income transactions for the invoice
- Resets status to `sent`
- Wraps in `db.transaction()`

**Cascade on transaction delete** (`transactions.ts:111-160`):
- If remaining payments < invoice total → reverts invoice to `sent`
- Wraps in `db.transaction()`

**Delete restriction** (`invoices.ts:408-423`):
- Only allows soft-delete for `draft` or `cancelled` invoices

All verified against konzept_v17.md — fully compliant.

### 2.2 Depreciation Calculation — Correct Formula, Inconsistent Implementation

The **formula** is correct per Swiss linear depreciation:
```
depreciableBase = purchase_price × (business_use_percent / 100)
annualDepreciation = depreciableBase / useful_life_years
purchase year = full depreciation (no proration)
```

The **sold-asset handling** is wrong in `db.ts` (see 1.2 above).

### 2.3 Year-End Finalization — CORRECT

- `ensureNotFinalized()` prevents edits to finalized years
- `finalize` saves current values + sets `finalized_at`
- `unfinalize` clears timestamp (UI confirmation only — acceptable for local app)
- Receivables computed from sent invoices `WHERE date <= {year}-12-31`

### 2.4 Invoice Number Generation — CORRECT

- Format: `INV-{YYYY}-{NNN}` (3-digit zero-padded)
- Retry loop (3 attempts) handles UNIQUE constraint race conditions
- Only retries when no custom number was provided

### 2.5 Receipt Number Generation — Acceptable

- Parses existing `file_path` values with regex to find max sequence number
- Could break if filenames are manually edited, but this is an edge case

---

## 3. Error Handling

### 3.1 No Structured Error Types

All IPC handlers throw plain `Error` objects:
```typescript
throw new Error('Invoice not found')
throw new Error('Paid invoices are read-only')
```

These arrive in the renderer as serialized strings. The renderer can only show the message — it can't distinguish error types programmatically (e.g., "not found" vs "validation error" vs "permission denied").

**Impact:** Low for v1. The app works, but error UX could be improved.

**Future improvement:** Create an `AppError` class with `code` field:
```typescript
class AppError extends Error {
  constructor(public code: string, message: string) {
    super(message)
  }
}
```

### 3.2 Missing try/catch in Some Renderer API Calls

Several views call `window.api.*` without catch blocks. Errors will be unhandled promise rejections — they'll silently fail or show as console errors.

**Fix during frontend redesign:** Ensure all API calls use try/catch with feedback toast.

### 3.3 Acceptable Silent Failures

These are intentional and correct:
- `bootstrap()` catches backup failure with `console.warn` — app should still start
- `invoices:markSent` catches PDF failure — sending must work even without PDF
- `runFilesystemSyncCheck()` failure logged but doesn't block startup

---

## 4. Proposed Shared Module Structure

After refactoring, the backend should have:

```
src/main/
├── lib/
│   ├── depreciation.ts        ← Single depreciation calculation (NEW)
│   ├── invoice-utils.ts       ← recalculateInvoiceTotal (EXTRACT)
│   ├── year-end-utils.ts      ← getSnapshot, computeReceivables (EXTRACT)
│   ├── path-safety.ts         ← assertPathWithin, assertSafeFilename (NEW)
│   ├── validation.ts          ← assertYear, assertPositiveAmount, etc. (NEW)
│   ├── formatters.ts          ← formatCurrency, formatDate (EXTRACT)
│   ├── gemini-ocr.ts          ← (existing)
│   ├── qr-invoice.ts          ← (existing)
│   ├── secure-secrets.ts      ← (existing)
│   └── startup-maintenance.ts ← (existing)
```

---

## 5. Minor Issues

### 5.1 `activate` Event Calls `bootstrap()` Again

In `src/main/index.ts:145-148`, clicking the dock icon when no windows exist calls `bootstrap()` — this re-runs the folder picker dialog and re-registers all IPC handlers. IPC handlers are registered via `ipcMain.handle()` which will throw if called twice with the same channel name.

**Fix:** Guard IPC registration to only run once, or use a flag.

### 5.2 Dual Folder Naming (REC/INV vs Receipts/Invoices)

The `initStores()` in `stores.ts` creates both `REC` and `Receipts` folders (and `INV`/`Invoices`). But the actual code only saves to `REC` and `INV`. The filesystem sync check looks in both.

**Fix:** Remove the `Receipts`/`Invoices` folder creation if they're not used. Or choose one naming convention and update everything.

### 5.3 Hidden BrowserWindow for PDF Rendering

`exports.ts:240-267` creates a hidden BrowserWindow with `sandbox: false` to render HTML to PDF. This is a standard Electron pattern but:
- The window is properly destroyed in `finally` — good
- `sandbox: false` is needed here since it's a utility window

No action needed, just noting for awareness.

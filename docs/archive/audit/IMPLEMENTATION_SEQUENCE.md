# Pioneer — Implementation Sequence

**Date:** 2026-03-19
**Total:** 8 implementation chats, ordered by dependencies

---

## Overview

```
Chat 1: Security Hardening ──────────┐
Chat 2: Backend Refactoring ─────────┤ (sequential)
                                     │
Chat 3: Design Tokens & Theme ───────┤ (parallel with 1-2)
                                     │
Chat 4: Component Library ───────────┤ (needs Chat 3)
Chat 5: Shared Utilities ───────────┤ (needs Chat 4)
                                     │
Chat 6: Core View Redesign ──────────┤ (needs Chats 4-5)
Chat 7: Secondary View Redesign ─────┤ (needs Chat 6)
Chat 8: Polish & Accessibility ──────┘ (needs Chats 6-7)
```

---

## Chat 1: Security Hardening

**Goal:** Fix all security findings from SECURITY_AUDIT.md without visual changes.

**Scope:**
1. Add `mutableFields` allowlist to 4 IPC update handlers
   - `transactions:update` → allowlist: `['date', 'amount', 'type', 'business_use_percent', 'category_name', 'is_deductible', 'account_name', 'account_type', 'invoice_id', 'project_id', 'description', 'notes', 'file_path', 'ocr_raw']`
   - `customers:update` → allowlist: `['name', 'email', 'phone', 'street', 'street_number', 'zip', 'city', 'country', 'notes', 'is_active']`
   - `invoices:update` → allowlist: `['number', 'customer_id', 'date', 'due_date', 'status', 'total', 'currency', 'notes', 'pdf_path', 'project_id']`
   - `invoiceItems:update` → allowlist: `['invoice_id', 'description', 'quantity', 'unit', 'unit_price']`

2. Create `src/main/lib/path-safety.ts`
   - `assertPathWithin(basePath, targetPath)` — containment check
   - `assertSafeFilename(name)` — alphanumeric + safe chars only
   - Apply to: `saveReceipt`, `saveReceiptBuffer`, `openReceipt`, `openPdf`, `scanReceipt`

3. Add input validation
   - `assertYear(year)` — integer, 2000-2100 range
   - `assertPositiveAmount(amount)` — number, > 0
   - `assertBUP(percent)` — integer, 1-100
   - Apply to all relevant handlers

4. Remove preload `else` fallback (`src/preload/index.ts:136-141`)

5. Test with `sandbox: true` in main window config

**Files to modify:**
- `src/main/ipc/transactions.ts`
- `src/main/ipc/customers.ts`
- `src/main/ipc/invoices.ts`
- `src/main/ipc/invoice-items.ts`
- `src/main/lib/path-safety.ts` (new)
- `src/main/lib/validation.ts` (new)
- `src/preload/index.ts`
- `src/main/index.ts`

**Verification:** Run `npm run typecheck` + manual test: create/update/delete transactions, invoices, assets. Open receipts, generate PDFs.

**Dependencies:** None — start here.

---

## Chat 2: Backend Refactoring

**Goal:** Deduplicate shared logic, fix depreciation inconsistency, clean up.

**Scope:**
1. Create `src/main/lib/depreciation.ts`
   - Single `calculateDepreciation()` function that handles sold-asset stop
   - Import in: `db.ts`, `exports.ts`
   - Expose via IPC for renderer (or pass computed values via existing handlers)

2. Create `src/main/lib/invoice-utils.ts`
   - Move `recalculateInvoiceTotal()` from invoices.ts and invoice-items.ts
   - Import in both handlers

3. Create `src/main/lib/year-end-utils.ts`
   - Move `getSnapshot()` and `computeReceivables()` from year-end.ts and exports.ts
   - Import in both handlers

4. Create `src/main/lib/formatters.ts`
   - Move `formatCurrency()`, `formatCurrencyWhole()`, `round2()`, `roundWhole()` from exports.ts

5. Clean up dual folder naming
   - Remove `Receipts`/`Invoices` folder creation from `stores.ts`
   - Keep both in filesystem sync check for backwards compatibility

6. Replace `strftime('%Y', date) = ?` with range queries in all SQL
   - `WHERE date >= ? AND date < ?` with computed year boundaries

7. Guard IPC registration against double-registration (fix `activate` event bug)

**Files to modify:**
- `src/main/lib/depreciation.ts` (new)
- `src/main/lib/invoice-unetils.ts` (new)
- `src/main/lib/year-end-utils.ts` (new)
- `src/main/lib/formatters.ts` (new)
- `src/main/db.ts`
- `src/main/ipc/invoices.ts`
- `src/main/ipc/invoice-items.ts`
- `src/main/ipc/year-end.ts`
- `src/main/ipc/exports.ts`
- `src/main/stores.ts`
- `src/main/index.ts`

**Verification:** Run `npm run typecheck`. Test: asset depreciation display for sold assets, year-end calculations, PDF export, Excel export. Verify all totals match.

**Dependencies:** Chat 1 (modifies some of the same files).

---

## Chat 3: Design Tokens & Theme Infrastructure

**Goal:** Set up CSS custom properties, Tailwind integration, and theme toggle — without changing any view styling yet.

**Scope:**
1. Define CSS custom properties in `src/renderer/src/assets/main.css`
   - Light theme tokens (`:root`)
   - Dark theme tokens (`.dark`)
   - See `FRONTEND_DESIGN_GUIDELINE.md` section 2 for exact values

2. Update `tailwind.config.mjs`
   - Extend theme colors to reference CSS variables
   - Remove unused Radix Vue / shadcn config if present

3. Create `src/renderer/src/composables/useTheme.ts`
   - `isDark`, `toggle()`, `init()`
   - Persist to localStorage

4. Update `App.vue`
   - Call `useTheme().init()` on mount
   - Keep current dark styling working (it should — `.dark` class applied = dark tokens active)

5. Create `ThemeToggle.vue` component
   - Sun/Moon icon toggle

6. Add ThemeToggle to Sidebar

**Files to modify:**
- `src/renderer/src/assets/main.css`
- `tailwind.config.mjs`
- `src/renderer/src/composables/useTheme.ts` (new)
- `src/renderer/src/components/ui/ThemeToggle.vue` (new)
- `src/renderer/src/components/Sidebar.vue`
- `src/renderer/src/App.vue`

**Verification:** Toggle between light/dark mode. Dark mode should look identical to current. Light mode will look "broken" (wrong text colors) because views still use hardcoded dark classes — this is expected and will be fixed in Chats 6-7.

**Dependencies:** None — can run in parallel with Chats 1-2.

---

## Chat 4: Component Library

**Goal:** Build 13 reusable components using design tokens.

**Scope:** Build each component per `FRONTEND_DESIGN_GUIDELINE.md` section 5:

1. **Button** — Extend existing with `loading` and `icon` props
2. **Input** — Extend existing with better focus styling
3. **InputField** — Label + error wrapper around Input/Select/Textarea
4. **Select** — Styled native select
5. **Textarea** — Styled textarea
6. **Card** — Surface container with #header/#footer slots
7. **Badge** — Status indicator (success/danger/warning/info/neutral)
8. **Modal** — Shared dialog shell with focus trap, Escape key, ARIA
9. **DataTable** — Sticky header, hover rows, empty state, cell slots
10. **Toast + ToastContainer** — Notification system (provide/inject)
11. **Tabs** — Horizontal tab bar with underline indicator
12. **EmptyState** — Icon + title + description + CTA
13. **DropZone** — File upload area

**Files to create:**
All in `src/renderer/src/components/ui/`:
- `InputField.vue`, `Select.vue`, `Textarea.vue` (new)
- `Badge.vue`, `Modal.vue`, `DataTable.vue` (new)
- `Toast.vue`, `ToastContainer.vue` (new)
- `Tabs.vue`, `EmptyState.vue`, `DropZone.vue` (new)
- Update: `Button.vue`, `Input.vue`, `Card.vue`

**Verification:** Create a temporary test page (`/dev` route) that renders every component in both themes. Verify visual appearance and keyboard interaction. Remove test page when done.

**Dependencies:** Chat 3 (needs design tokens).

---

## Chat 5: Shared Frontend Utilities

**Goal:** Extract duplicated code into shared modules.

**Scope:**
1. Create `src/renderer/src/lib/formatters.ts`
   - `formatCurrency(value: number): string`
   - `formatDate(date: string): string`
   - `transactionTypeLabel: Record<string, string>`
   - `transactionTypeColor: Record<string, string>` (maps to badge variants)
   - `invoiceStatusLabel: Record<string, string>`
   - `invoiceStatusVariant: Record<string, BadgeVariant>`

2. Create `src/renderer/src/composables/useFeedback.ts`
   - Provide/inject pattern working with Toast component
   - `showSuccess(message)`, `showError(message)`, `showInfo(message)`

3. Update composables to add error handling
   - `useTransactions`, `useInvoices`, `useAssets` — add `error` ref, try/catch in `load()`

4. Create `src/renderer/src/lib/api.ts` (optional)
   - Wrapper around `window.api` calls with automatic error handling

**Files to create/modify:**
- `src/renderer/src/lib/formatters.ts` (new)
- `src/renderer/src/composables/useFeedback.ts` (new)
- `src/renderer/src/composables/useTransactions.ts`
- `src/renderer/src/composables/useInvoices.ts`
- `src/renderer/src/composables/useAssets.ts`
- `src/renderer/src/App.vue` (add ToastContainer)

**Verification:** Ensure existing views still work (they still use local formatters — migration happens in Chats 6-7).

**Dependencies:** Chat 4 (uses Toast component).

---

## Chat 6: Core View Redesign

**Goal:** Redesign Dashboard, Transactions, and Invoices using the new component library and design system.

**Scope:**
1. **Dashboard.vue** — Redesign with:
   - KPI cards using Card component
   - DataTable for recent transactions
   - Badge for status indicators
   - Token-based colors (replace all hardcoded)

2. **Transactions.vue** — Redesign with:
   - Page header pattern
   - Filter bar (inline selects)
   - DataTable with cell slots for badges, currency
   - EmptyState when no data
   - Replace local formatCurrency/formatDate with shared imports

3. **TransactionDialog.vue** — Refactor with:
   - Modal component (replace custom overlay)
   - InputField for labeled inputs
   - DropZone for receipt upload
   - useFeedback for toast notifications

4. **Invoices.vue** — Redesign with:
   - DataTable with status badges
   - Consistent action buttons
   - Replace local formatters

5. **InvoiceDialog.vue** + **PaymentDialog.vue** — Refactor with Modal + InputField

**Files to modify:**
- `src/renderer/src/views/Dashboard.vue`
- `src/renderer/src/views/Transactions.vue`
- `src/renderer/src/views/Invoices.vue`
- `src/renderer/src/components/transactions/TransactionDialog.vue`
- `src/renderer/src/components/invoices/InvoiceDialog.vue`
- `src/renderer/src/components/invoices/PaymentDialog.vue`

**Verification:** Test each view in both light and dark mode. Verify all CRUD operations still work. Check data displays correctly. Test filter functionality.

**Dependencies:** Chats 4-5.

---

## Chat 7: Secondary View Redesign

**Goal:** Redesign Assets, Customers, Settings, YearEnd + decompose YearEnd.

**Scope:**
1. **YearEnd.vue (943 lines → decompose):**
   - Create `views/year-end/YearEndPage.vue` — container with tabs + finalization
   - Create `views/year-end/IncomeTab.vue`
   - Create `views/year-end/ExpensesTab.vue`
   - Create `views/year-end/DepreciationTab.vue`
   - Create `views/year-end/PrivateTab.vue`
   - Create `views/year-end/NetWorthTab.vue`
   - Create `views/year-end/Formular14Tab.vue`
   - Create `views/year-end/AHVTab.vue`
   - Use Tabs component, Card, DataTable, Badge
   - Remove inline depreciation calculation (use backend-provided values)

2. **Assets.vue** — Redesign with DataTable, Badge, EmptyState

3. **AssetDialog.vue**, **AssetDetailModal.vue**, **SellDialog.vue** — Refactor with Modal

4. **Customers.vue** — Redesign with DataTable, EmptyState

5. **Settings.vue** — Redesign with:
   - Section-based layout (not tabs)
   - Card per section
   - InputField for all form fields
   - ThemeToggle integration in new "Darstellung" section
   - Replace `confirm()`/`prompt()` with custom dialogs

6. **Sidebar.vue** — Apply token-based styling, match guideline

7. **Update router** if YearEnd path changes (e.g., nested routes)

**Files to modify/create:**
- `src/renderer/src/views/YearEnd.vue` → decomposed into 8 files
- `src/renderer/src/views/Assets.vue`
- `src/renderer/src/views/Customers.vue`
- `src/renderer/src/views/Settings.vue`
- `src/renderer/src/components/assets/AssetDialog.vue`
- `src/renderer/src/components/assets/AssetDetailModal.vue`
- `src/renderer/src/components/assets/SellDialog.vue`
- `src/renderer/src/components/Sidebar.vue`
- `src/renderer/src/router.ts`

**Verification:** Test all views in both themes. Test year-end finalization workflow. Test asset sell/dispose. Test settings save.

**Dependencies:** Chat 6 (same patterns and components).

---

## Chat 8: Polish & Accessibility

**Goal:** Final consistency pass, full accessibility, loading states, transitions.

**Scope:**
1. **Accessibility:**
   - Add `role="dialog"` + `aria-modal="true"` to Modal component
   - Add `aria-label` to all icon-only buttons
   - Add `aria-current="page"` to active sidebar link
   - Verify focus trap works in all modals
   - Verify Escape closes all modals
   - Add `role="alert"` to toast messages
   - Test full keyboard navigation flow

2. **Loading states:**
   - Add loading skeleton to DataTable
   - Add loading spinner to Button (already has variant, wire up)
   - Ensure all async operations show loading feedback

3. **Transitions:**
   - Verify modal enter/exit animations
   - Verify toast animations
   - Verify page transition works with new components

4. **Consistency review:**
   - Verify all views use token-based colors (no hardcoded neutrals remaining)
   - Verify spacing is consistent per guideline
   - Verify typography scale is consistent
   - Verify both themes look correct on every view

5. **Replace remaining native dialogs:**
   - `confirm()` in year changeover → custom ConfirmDialog
   - Any `prompt()` calls → custom InputDialog

**Files to modify:**
- All view and component files (minor tweaks)
- `src/renderer/src/components/ui/Modal.vue` (a11y attributes)
- `src/renderer/src/composables/useAppState.ts` (replace native dialogs)

**Verification:** Full manual walkthrough of every feature in both themes. Tab through every form and dialog. Screen reader test if possible.

**Dependencies:** Chats 6-7.

---

## Quick Reference: What to Tell Claude in Each Chat

### Chat 1 Prompt
> "Apply all fixes from docs/audit/SECURITY_AUDIT.md. Follow the mutableFields allowlist pattern from assets:update. Create path-safety.ts and validation.ts utilities. Remove the preload else fallback. Run typecheck when done."

### Chat 2 Prompt
> "Apply all fixes from docs/audit/BACKEND_AUDIT.md. Extract shared utilities as described. Fix the depreciation inconsistency. Replace strftime year filters with range queries. Run typecheck when done."

### Chat 3 Prompt
> "Set up the design token system from docs/audit/FRONTEND_DESIGN_GUIDELINE.md sections 2-3. Create CSS variables, update Tailwind config, create useTheme composable and ThemeToggle component. Don't change any view styling yet."

### Chat 4 Prompt
> "Build the 13-component library from docs/audit/FRONTEND_DESIGN_GUIDELINE.md section 5. Use design tokens. Include ARIA attributes and keyboard handling. Create a test page to verify all components."

### Chat 5 Prompt
> "Extract shared frontend utilities as described in docs/audit/FRONTEND_AUDIT.md section 6. Create formatters.ts, useFeedback.ts, update composables with error handling."

### Chat 6 Prompt
> "Redesign Dashboard, Transactions, and Invoices views following docs/audit/FRONTEND_DESIGN_GUIDELINE.md. Use the new component library. Replace all hardcoded colors with tokens. Test in both themes."

### Chat 7 Prompt
> "Redesign Assets, Customers, Settings, and decompose YearEnd.vue (943 lines → 8 files) following docs/audit/FRONTEND_DESIGN_GUIDELINE.md. Use the new component library."

### Chat 8 Prompt
> "Final polish: full accessibility pass, loading skeletons, verify both themes on every view, replace native confirm/prompt dialogs. See docs/audit/FRONTEND_AUDIT.md section 4 for accessibility requirements."

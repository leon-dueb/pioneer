# Pioneer v1 — Frontend Audit

**Date:** 2026-03-19
**Scope:** Component architecture, state management, accessibility, design consistency

---

## Summary

The frontend is functional but needs significant restructuring for maintainability and UX. The component library is too minimal (3 components, 1 unused), views are oversized monoliths, there is **zero accessibility**, dark mode is hardcoded everywhere, and utility functions are duplicated across views.

| Area | Status | Action Needed |
|------|--------|---------------|
| Component library | Minimal (3 primitives) | Build 13-component system |
| View decomposition | Monolithic (943-line max) | Split into sub-components |
| State management | Works but fragile | Improve error handling |
| Accessibility | None | Full ARIA/keyboard pass |
| Theme system | Hardcoded dark | CSS variables + light/dark toggle |
| Code reuse | Heavy duplication | Extract shared utilities |

---

## 1. View Size Analysis

| View | Lines | Assessment |
|------|-------|------------|
| `YearEnd.vue` | 943 | Critical — needs decomposition into 7 tab components |
| `Invoices.vue` | 571 | High — inline dialog, table, and actions logic |
| `Settings.vue` | 486 | Medium — multiple settings sections inline |
| `Transactions.vue` | 376 | Medium — filterable table + dialog trigger |
| `Assets.vue` | 375 | Medium — table + multiple dialog triggers |
| `Customers.vue` | 300 | Acceptable |
| `Dashboard.vue` | 210 | Good |
| **Total** | **3,261** | |

### Recommended Decomposition

**YearEnd.vue (943 lines → ~7 files):**
- `YearEndPage.vue` — tab container, snapshot loading, finalization controls
- `YearEndIncome.vue` — Tab 1: income summary
- `YearEndExpenses.vue` — Tab 2: expense breakdown with BUP
- `YearEndDepreciation.vue` — Tab 3: depreciation table
- `YearEndPrivate.vue` — Tab 4: private account
- `YearEndNetWorth.vue` — Tab 5: net worth calculation
- `YearEndFormular14.vue` — Tab 6: Form 14 Sektion B
- `YearEndAHV.vue` — Tab 7: AHV calculator

**Invoices.vue (571 lines → ~3 files):**
- `InvoicesPage.vue` — table + filter bar
- `InvoiceRow.vue` — single invoice row with action buttons
- Keep `InvoiceDialog.vue` and `PaymentDialog.vue` (already separate)

---

## 2. Component Library

### Current State: 3 Components

| Component | File | Lines | Used? |
|-----------|------|-------|-------|
| `Button` | `components/ui/button/Button.vue` | ~60 | Yes — extensively |
| `Input` | `components/ui/input/Input.vue` | ~30 | Yes — in forms |
| `Card` | `components/ui/card/Card.vue` | ~20 | **No — unused** |

### What's Missing

These UI patterns are **reimplemented inline** in every view:

**Modal/Dialog overlay** — Each dialog component (TransactionDialog, InvoiceDialog, PaymentDialog, AssetDialog, AssetDetailModal, SellDialog) implements its own:
```html
<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
  <div class="bg-neutral-900 rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
    <!-- header with X button -->
    <!-- body -->
    <!-- footer with buttons -->
  </div>
</div>
```
This is copy-pasted 6 times with minor variations.

**Badge/Status indicator** — Invoice status badges, transaction type badges, asset status badges are all inline `<span>` elements with conditional classes.

**Select dropdown** — Native `<select>` with Tailwind styling, repeated in every form.

**Table** — `<table>` with sticky header, hover rows, repeated in every list view.

**Feedback/Toast** — Success/error banners reimplemented in every view:
```typescript
const feedback = ref<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)
```

**Tabs** — YearEnd.vue implements its own tab system inline.

**Empty state** — Various "Keine Daten vorhanden" messages with no consistent component.

---

## 3. State Management

### Pattern: Module-Level Reactive Refs

**Global state** (`composables/useAppState.ts`):
```typescript
export const activeYear = ref(new Date().getFullYear())
export const settingsState = ref<Settings | null>(null)
```

These are module-level singletons — any component importing them shares the same instance.

**Data composables** (`useTransactions`, `useInvoices`, `useAssets`):
```typescript
export function useTransactions(yearRef: Ref<number>) {
  const transactions = ref<TransactionWithEffective[]>([])
  const loading = ref(false)
  // ... load(), watch()
  return { transactions, loading, load }
}
```

### Issues

1. **No caching/deduplication** — Each `useTransactions()` call creates new refs and fetches fresh data. If two components call `useTransactions(activeYear)`, they each make independent IPC calls.

2. **No error state** — Composables track `loading` but not `error`. Failed API calls silently fail.

3. **No devtools support** — Module-level refs aren't visible in Vue DevTools (unlike Pinia stores).

4. **Re-fetch on mount** — Every component that uses a composable triggers a fresh load on mount, even if data was just loaded.

### Recommendation

For a local desktop app with small datasets, the current approach is **acceptable**. Don't migrate to Pinia just for the sake of it — the composable pattern works. But:
- Add `error` state to composables
- Consider a simple cache (only re-fetch if data is stale or year changed)
- The `watch(yearRef, load)` pattern is correct and should be kept

---

## 4. Accessibility — Critical Gap

### No ARIA Attributes

Searched the entire frontend for `aria-` attributes — **zero results**. No `role`, no `aria-label`, no `aria-describedby`.

### No Keyboard Navigation

- **Modals:** No `Escape` key handler to close. No focus trapping (Tab can reach behind the modal).
- **Tables:** No keyboard navigation for row selection.
- **Dialogs:** No `autofocus` on first input when dialog opens.
- **Navigation:** Sidebar links have no `aria-current` for active state.

### Native Dialogs Instead of Custom

`useAppState.ts:56-93` uses `confirm()` and `prompt()` for the year changeover flow. These are blocking native browser dialogs — they work but break the visual flow and can't be styled.

### Recommendations for Chat 8 (Accessibility)

1. Add `role="dialog"` and `aria-modal="true"` to all modals
2. Add `aria-label` to icon-only buttons
3. Implement focus trap utility for modals
4. Add `Escape` key handler to close modals
5. Add `autofocus` directive to first input in dialogs
6. Replace `confirm()`/`prompt()` with custom dialog components
7. Add `aria-current="page"` to active sidebar link
8. Add `role="alert"` to feedback/toast messages

---

## 5. Theme System — Hardcoded Dark Mode

### Current State

All dark colors are hardcoded as default values:

**`App.vue:13`:**
```html
<div class="flex h-screen w-screen bg-black overflow-hidden font-sans text-neutral-100">
```

**`App.vue:15`:**
```html
<main class="flex-1 h-full overflow-y-auto bg-[#0a0a0a]">
```

Throughout all views:
- `bg-black`, `bg-[#0a0a0a]`, `bg-neutral-900`, `bg-neutral-950`
- `text-neutral-100`, `text-neutral-400`, `text-neutral-500`
- `border-neutral-800`, `border-neutral-700`
- `hover:bg-neutral-800/30`

### Tailwind Config

`tailwind.config.mjs` has `darkMode: ['class']` configured but the `dark` class is never applied to `<html>`. All dark colors are the default — there is no light mode.

### What's Needed

1. **CSS custom properties** for all semantic colors
2. **Two token sets** (light + dark) that swap when `<html class="dark">` is toggled
3. **Tailwind integration** using `@theme` or `theme.extend.colors` to reference CSS variables
4. **Toggle mechanism** with `localStorage` persistence
5. **Replace all hardcoded colors** in templates with token-based classes

This is a significant effort — see `FRONTEND_DESIGN_GUIDELINE.md` for the full specification.

---

## 6. Duplicated Utilities

### `formatCurrency` — 5 implementations

**Pattern:**
```typescript
function formatCurrency(value: number): string {
  return new Intl.NumberFormat('de-CH', {
    style: 'currency', currency: 'CHF',
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }).format(value)
}
```

**Found in:**
- `Dashboard.vue` (inline)
- `Transactions.vue` (inline)
- `Invoices.vue` (inline)
- `YearEnd.vue` (inline)
- `exports.ts` (backend)

### `formatDate` — 4 implementations

Typically: `new Date(dateStr).toLocaleDateString('de-CH')`

### Transaction type labels — 2 implementations

```typescript
const typeLabels: Record<string, string> = {
  income: 'Einnahme', expense: 'Ausgabe', ...
}
```

### Feedback pattern — 7 implementations

Every view has its own `feedback` ref + `setFeedback()` function + template block.

### Fix

Create `src/renderer/src/lib/formatters.ts`:
```typescript
export function formatCurrency(value: number): string { ... }
export function formatDate(date: string): string { ... }
export const transactionTypeLabel: Record<string, string> = { ... }
```

Create `src/renderer/src/composables/useFeedback.ts`:
```typescript
export function useFeedback() {
  const feedback = ref(null)
  function setFeedback(type, message, duration = 3000) { ... }
  return { feedback, setFeedback }
}
```

---

## 7. Dialog Components Assessment

| Dialog | File | Lines | Quality |
|--------|------|-------|---------|
| TransactionDialog | `components/transactions/TransactionDialog.vue` | ~380 | Large — handles OCR, file upload, all fields |
| InvoiceDialog | `components/invoices/InvoiceDialog.vue` | ~350 | Large — inline item table editing |
| PaymentDialog | `components/invoices/PaymentDialog.vue` | ~150 | Reasonable |
| AssetDialog | `components/assets/AssetDialog.vue` | ~274 | Reasonable |
| AssetDetailModal | `components/assets/AssetDetailModal.vue` | ~180 | Good |
| SellDialog | `components/assets/SellDialog.vue` | ~150 | Reasonable |

All 6 implement their own modal overlay. After extracting a shared `Modal` component, each dialog would shrink by ~20-30 lines.

---

## 8. Router Setup

`src/renderer/src/router.ts` uses `createWebHashHistory()` — correct for Electron (hash-based routing works with `file://` protocol).

Routes are flat (no nested routes). All 7 views are at the top level. This is appropriate for the app's structure.

---

## 9. Action Items Summary

| Priority | Action | Chat |
|----------|--------|------|
| 1 | Create CSS custom property system + theme toggle | Chat 3 |
| 2 | Build 13-component library (Modal, Badge, Table, Tabs, Toast, etc.) | Chat 4 |
| 3 | Extract shared utilities (formatters, useFeedback) | Chat 5 |
| 4 | Redesign core views with new components | Chat 6 |
| 5 | Decompose YearEnd.vue + redesign secondary views | Chat 7 |
| 6 | Full accessibility pass | Chat 8 |

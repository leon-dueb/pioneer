import type { AccountType } from '../../../shared/types'
import type { PaymentInput, PdfUpload, SaveExpenseInput } from '../../../shared/contracts'

/**
 * Pure decision/assembly logic behind ExpenseEditor.vue and PaymentFields.vue, extracted so it is
 * testable without a component-rendering harness (this repo has no @vue/test-utils/jsdom — see
 * tests/main/record-list-state.test.ts's own comment, and the Task 8 pattern it set).
 */

// ─── PaymentFields: which controls show for a given status ───────────────

/** The only two states the create-time toggle offers. 'open'/'overdue' are either legacy or a
 * derived display state (from due_date), never something this form writes — see the design
 * spec's "Overdue is derived from due date, not another manual status." */
export type ExpensePaymentToggleStatus = 'paid' | 'to_pay'

export type PaymentFieldVisibility = {
  showPaymentDate: boolean
  showAccount: boolean
  showDueDate: boolean
}

/**
 * Mutually exclusive by status, not both always visible: a paid expense captures payment
 * date + account; an open one may optionally carry a due date. Never both at once.
 */
export function resolvePaymentFieldVisibility(
  status: ExpensePaymentToggleStatus
): PaymentFieldVisibility {
  const paid = status === 'paid'
  return {
    showPaymentDate: paid,
    showAccount: paid,
    showDueDate: !paid
  }
}

// ─── ExpenseEditor: assembling a SaveExpenseInput from form state ────────

export type ExpenseFormState = {
  id?: number
  documentDate: string
  amount: number
  description: string
  /** '' means "not selected" — invalid for an ordinary expense, ignored for an asset. */
  categoryName: string
  businessUsePercent: number
  projectId: string | null
  notes: string
  /** Create-time-only: attaches the atomic expense+asset operation instead of an ordinary
   * deductible expense line (see createExpenseService.saveExpense). Never applies in edit mode —
   * flipping expense <-> capital_expenditure or attaching/detaching an asset after the fact is
   * not supported by the backend. */
  isAsset: boolean
  assetName: string
  assetUsefulLifeYears: number | null
  /** Create-time-only payment toggle; in edit mode payment status changes only through the
   * explicit recordPayment/undoPayment actions, never through this form (see design spec's
   * "Undo and restore": "not a status-select side effect"). */
  paymentStatus: ExpensePaymentToggleStatus
  paymentDate: string
  paymentAccount: AccountType
  dueDate: string | null
}

export type BuildSaveExpenseInputResult =
  | { ok: true; input: SaveExpenseInput }
  | { ok: false; error: string }

/**
 * Validates and assembles the exact payload createExpenseService.saveExpense expects, for both
 * create and edit. This is the single place that decides what becomes `payment`/`due_date`/
 * `asset` — ExpenseEditor.vue calls this once and hands the result straight to
 * `window.api.transactions.saveExpense`, so a category change, an amount edit or a new asset
 * purchase all go through the exact same assembly and the exact same IPC call.
 */
export function buildSaveExpenseInput(
  form: ExpenseFormState,
  mode: 'create' | 'edit',
  receipt?: PdfUpload
): BuildSaveExpenseInputResult {
  if (!form.documentDate) {
    return { ok: false, error: 'Bitte ein Datum angeben.' }
  }
  if (!Number.isFinite(form.amount) || form.amount <= 0) {
    return { ok: false, error: 'Bitte einen gültigen Betrag grösser 0 eingeben.' }
  }
  if (!form.description.trim()) {
    return { ok: false, error: 'Bitte eine Beschreibung eingeben.' }
  }
  if (!form.isAsset && !form.categoryName) {
    return { ok: false, error: 'Bitte eine Kategorie wählen.' }
  }
  if (
    !Number.isFinite(form.businessUsePercent) ||
    form.businessUsePercent < 1 ||
    form.businessUsePercent > 100
  ) {
    return { ok: false, error: 'Geschäftlicher Anteil muss zwischen 1 und 100 liegen.' }
  }
  if (mode === 'create' && form.isAsset) {
    if (!form.assetName.trim()) {
      return { ok: false, error: 'Bitte einen Namen für die Anlage angeben.' }
    }
    if (!Number.isInteger(form.assetUsefulLifeYears) || (form.assetUsefulLifeYears ?? 0) < 1) {
      return { ok: false, error: 'Bitte eine gültige Nutzungsdauer (ganze Jahre) angeben.' }
    }
  }
  if (mode === 'create' && form.paymentStatus === 'paid' && !form.paymentDate) {
    return { ok: false, error: 'Bitte ein Zahlungsdatum angeben.' }
  }

  const payment: PaymentInput | null =
    mode === 'create' && form.paymentStatus === 'paid'
      ? { date: form.paymentDate, account: form.paymentAccount }
      : null

  // due_date is create-time-only: createExpenseService.saveExpense's edit-path UPDATE statement
  // never touches the due_date column at all (grouped with the other payment-only fields), so an
  // edit-mode value here would silently be dropped. Always send null in edit mode rather than
  // imply a change that cannot take effect.
  const dueDate =
    mode === 'create' && form.paymentStatus === 'to_pay' ? form.dueDate?.trim() || null : null

  const input: SaveExpenseInput = {
    ...(form.id !== undefined ? { id: form.id } : {}),
    document_date: form.documentDate,
    due_date: dueDate,
    amount: Number(form.amount),
    description: form.description.trim(),
    category_name: form.isAsset ? '' : form.categoryName,
    business_use_percent: Number(form.businessUsePercent),
    project_id: form.projectId || null,
    notes: form.notes.trim() || null,
    payment,
    ...(receipt ? { receipt } : {}),
    ...(mode === 'create' && form.isAsset
      ? {
          asset: {
            name: form.assetName.trim(),
            useful_life_years: Number(form.assetUsefulLifeYears)
          }
        }
      : {})
  }

  return { ok: true, input }
}

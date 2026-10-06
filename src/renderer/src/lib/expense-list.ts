// What the Ausgaben list knows about an expense: its status bucket, its category label and
// the category filter. Pure, so it runs in the Node test harness.
import type { Transaction } from '../../../shared/types'
import { getPaymentDisplayStatus } from './due-status'

/** The list's status buckets. "Fällig bald" stays a pill inside "Zu bezahlen". */
export type ExpenseStatus = 'to_pay' | 'overdue' | 'paid'

export const EXPENSE_STATUS_LABELS: Record<ExpenseStatus, string> = {
  to_pay: 'Zu bezahlen',
  overdue: 'Überfällig',
  paid: 'Bezahlt'
}

/** The category filter's value for purchases booked as an asset, which carry no category. */
export const ASSET_CATEGORY = '__asset__'

export const ASSET_CATEGORY_LABEL = 'Anlage'

type ExpenseLike = Pick<Transaction, 'type' | 'payment_status' | 'due_date' | 'category_name'>

/** Ordinary expenses and asset purchases (capital_expenditure) both belong in Ausgaben. */
export function isExpense(transaction: Pick<Transaction, 'type'>): boolean {
  return transaction.type === 'expense' || transaction.type === 'capital_expenditure'
}

export function expenseStatus(transaction: ExpenseLike, todayIso?: string): ExpenseStatus {
  const display = getPaymentDisplayStatus(transaction, todayIso)
  if (display === 'paid') return 'paid'
  if (display === 'overdue') return 'overdue'
  return 'to_pay'
}

/** The category to show: an asset purchase has none of its own and shows "Anlage". */
export function expenseCategory(transaction: ExpenseLike): string | null {
  if (transaction.type === 'capital_expenditure') return ASSET_CATEGORY_LABEL
  return transaction.category_name || null
}

export function matchesCategory(transaction: ExpenseLike, value: string | number): boolean {
  if (value === ASSET_CATEGORY) return transaction.type === 'capital_expenditure'
  return transaction.type !== 'capital_expenditure' && transaction.category_name === value
}

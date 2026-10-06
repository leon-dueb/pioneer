// The Einnahmen list: Pioneer-generated and imported invoices plus standalone income transactions
// (income not tied to any invoice, see DirectIncomePage.vue) in one stably keyed list. Pure, so
// the merge, status and totals rules are testable without rendering (tests/main/income-list.test.ts).
import type { Invoice, Transaction } from '../../../shared/types'
import type { StatusVariant } from './formatters'
import { getInvoiceDisplayStatus } from './due-status'
import { todayIso as localToday } from './dates'

export type IncomeListEntry =
  | { key: string; kind: 'invoice'; date: string; invoice: Invoice }
  | { key: string; kind: 'transaction'; date: string; transaction: Transaction }

/**
 * Merges invoices and standalone income transactions into one list with stable,
 * collision-proof keys (`invoice-<id>` / `transaction-<id>`) so Vue's `:key` stays stable
 * across re-renders even though the two id spaces overlap numerically.
 *
 * A transaction is included only when it is `type === 'income'` AND `invoice_id === null`.
 * Both payment writers that create an income transaction linked to an invoice
 * (invoices.ts markPaid, income-import.ts recordPaymentIfRequested) always set `invoice_id` —
 * so this filter is exactly "a payment transaction linked to an invoice is never also shown as
 * a separate income row" (it's already represented by the invoice's own paid status).
 *
 * Sorted by date descending, id descending as a tiebreak (stable, deterministic ordering that
 * doesn't depend on which array — invoices or transactions — a given date came from).
 */
export function buildIncomeRows(
  invoices: Invoice[],
  transactions: Transaction[]
): IncomeListEntry[] {
  const invoiceRows: IncomeListEntry[] = invoices.map((invoice) => ({
    key: `invoice-${invoice.id}`,
    kind: 'invoice',
    date: invoice.date,
    invoice
  }))

  const transactionRows: IncomeListEntry[] = transactions
    .filter((transaction) => transaction.type === 'income' && transaction.invoice_id === null)
    .map((transaction) => ({
      key: `transaction-${transaction.id}`,
      kind: 'transaction',
      date: transaction.date,
      transaction
    }))

  const idOf = (entry: IncomeListEntry): number =>
    entry.kind === 'invoice' ? entry.invoice.id : entry.transaction.id

  return [...invoiceRows, ...transactionRows].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    return idOf(b) - idOf(a)
  })
}

/** One status per row, so the status filter's counts add up: "Offen" is open and not due soon. */
export type IncomeStatus = 'draft' | 'sent' | 'due_soon' | 'overdue' | 'paid' | 'cancelled'

/** Filter labels, in the order the status filter shows them. */
export const INCOME_STATUS_LABELS: Record<IncomeStatus, string> = {
  draft: 'Entwurf',
  sent: 'Offen',
  due_soon: 'Fällig bald',
  overdue: 'Überfällig',
  paid: 'Bezahlt',
  cancelled: 'Storniert'
}

const STATUS_VARIANTS: Record<IncomeStatus, StatusVariant> = {
  draft: 'neutral',
  sent: 'neutral',
  due_soon: 'caution',
  overdue: 'negative',
  paid: 'positive',
  cancelled: 'neutral'
}

/** What the list total includes, for the footer. */
export const INCOME_TOTAL_NOTE = 'ohne Entwürfe und Stornos'

/**
 * Drafts aren't invoiced yet and cancelled invoices were never owed, so neither counts as
 * income. Everything else does: open, due and overdue invoices, paid ones and direct income.
 */
export function countsTowardTotal(status: IncomeStatus): boolean {
  return status !== 'draft' && status !== 'cancelled'
}

export function incomeStatusOf(entry: IncomeListEntry, todayIso: string): IncomeStatus {
  // A standalone income transaction is, by construction, already received.
  if (entry.kind === 'transaction') return 'paid'
  return getInvoiceDisplayStatus(entry.invoice, todayIso) as IncomeStatus
}

/** Whole days since the due date; 0 when it isn't past. */
export function daysOverdue(dueDate: string | null | undefined, todayIso: string): number {
  if (!dueDate) return 0
  const due = Date.parse(`${dueDate}T00:00:00Z`)
  const today = Date.parse(`${todayIso}T00:00:00Z`)
  if (!Number.isFinite(due) || !Number.isFinite(today)) return 0
  return Math.max(0, Math.round((today - due) / 86_400_000))
}

/** The pill: "Überfällig · 3 Tage" carries the days, every other status its plain label. */
export function incomeStatusPill(
  status: IncomeStatus,
  dueDate: string | null | undefined,
  todayIso: string = localToday()
): { label: string; variant: StatusVariant } {
  const variant = STATUS_VARIANTS[status] ?? 'neutral'
  if (status === 'overdue') {
    const days = daysOverdue(dueDate, todayIso)
    if (days > 0) {
      return { label: `Überfällig · ${days} ${days === 1 ? 'Tag' : 'Tage'}`, variant }
    }
  }
  return { label: INCOME_STATUS_LABELS[status] ?? status, variant }
}

/** A list row: what the table, the search and the filters read. */
export interface IncomeRow {
  key: string
  kind: 'invoice' | 'transaction'
  id: number
  /** The number to show: an imported invoice's own number when it has one. */
  number: string
  /** Pioneer's internal number (INV-/IMP-), also searchable. */
  internalNumber: string
  /** Customer name; empty for direct income. */
  customer: string
  customerId: number | null
  description: string
  date: string
  dueDate: string | null
  status: IncomeStatus
  amount: number
  imported: boolean
  invoice: Invoice | null
  transaction: Transaction | null
}

export function toIncomeRows(
  entries: IncomeListEntry[],
  customerName: (id: number) => string,
  todayIso: string
): IncomeRow[] {
  return entries.map((entry) => {
    const status = incomeStatusOf(entry, todayIso)
    if (entry.kind === 'invoice') {
      const invoice = entry.invoice
      return {
        key: entry.key,
        kind: 'invoice',
        id: invoice.id,
        number: invoice.external_number || invoice.number,
        internalNumber: invoice.number,
        customer: customerName(invoice.customer_id),
        customerId: invoice.customer_id,
        description: invoice.description ?? '',
        date: invoice.date,
        dueDate: invoice.due_date,
        status,
        amount: invoice.total,
        imported: invoice.source === 'imported',
        invoice,
        transaction: null
      }
    }
    const transaction = entry.transaction
    return {
      key: entry.key,
      kind: 'transaction',
      id: transaction.id,
      number: '',
      internalNumber: '',
      customer: '',
      customerId: null,
      description: transaction.description ?? '',
      date: transaction.date,
      dueDate: null,
      status,
      amount: transaction.amount,
      imported: false,
      invoice: null,
      transaction
    }
  })
}

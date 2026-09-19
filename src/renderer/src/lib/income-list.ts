// Task 9 (Pioneer refinement): pure merge logic for the Einnahmen (income) list, which combines
// Pioneer-generated/imported invoices with standalone income transactions (income not tied to any
// invoice — see DirectIncomePage.vue) into one stably-keyed list. Extracted out of Invoices.vue so
// the merge/exclusion rule is testable without a component-rendering harness (this repo has no
// @vue/test-utils/jsdom — see tests/main/income-list.test.ts).
import type { Invoice, Transaction } from '../../../shared/types'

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

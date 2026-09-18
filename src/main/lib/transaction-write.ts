import type { Transaction } from '../../shared/types'
import type { TransactionCreateInput } from '../../shared/contracts'

/** Exactly the named parameters bound by the transactions:create INSERT, in the INSERT's column types. */
export type TransactionCreateRow = Pick<
  Transaction,
  | 'date'
  | 'document_date'
  | 'amount'
  | 'type'
  | 'business_use_percent'
  | 'category_name'
  | 'is_deductible'
  | 'account_name'
  | 'account_type'
  | 'description'
  | 'notes'
  | 'file_path'
  | 'invoice_id'
  | 'project_id'
  | 'ocr_raw'
  | 'payment_status'
>

/**
 * Shapes the row the legacy generic writer inserts. It predates document_date/due_date/
 * payment_date_inferred, so it defaults document_date to the write's own date to match what
 * migration 9 backfills for every pre-existing row; due_date and payment_date_inferred are left
 * to their column defaults (NULL and 0 — a new write always has a known, non-inferred date).
 */
export function buildTransactionCreateRow(data: TransactionCreateInput): TransactionCreateRow {
  return {
    date: data.date,
    document_date: data.date,
    amount: data.amount,
    type: data.type,
    business_use_percent: data.business_use_percent,
    category_name: data.category_name ?? null,
    is_deductible: data.is_deductible ?? 1,
    account_name: data.account_name ?? null,
    account_type: data.account_type ?? null,
    description: data.description ?? null,
    notes: data.notes ?? null,
    file_path: data.file_path ?? null,
    invoice_id: data.invoice_id ?? null,
    project_id: data.project_id ?? null,
    ocr_raw: data.ocr_raw ?? null,
    payment_status: data.payment_status ?? null
  }
}

import type Database from 'better-sqlite3'
import type { Transaction } from '../../shared/types'
import type { TransactionCreateInput } from '../../shared/contracts'
import { assertPositiveAmount, assertBUP, assertIsoDate } from '../lib/validation'
import { buildTransactionCreateRow } from '../lib/transaction-write'
import { assertYearOpen, yearOf } from './period-guards'

/**
 * The generic transaction writer behind transactions:create (private bookings, direct income).
 * A booking dated in a closed year is refused like every other write into it.
 */
export function createTransaction(db: Database.Database, data: TransactionCreateInput): unknown {
  assertPositiveAmount(data.amount)
  assertBUP(data.business_use_percent)
  assertIsoDate(data.date)
  if (data.payment_status === 'open') {
    throw new Error('Open is a display state, not a storable payment status')
  }
  assertYearOpen(db, yearOf(data.date))

  const stmt = db.prepare(`
    INSERT INTO transactions (date, amount, type, business_use_percent,
      category_name, is_deductible, account_name, account_type,
      description, notes, file_path, invoice_id, project_id, ocr_raw, payment_status, document_date)
    VALUES (@date, @amount, @type, @business_use_percent,
      @category_name, @is_deductible, @account_name, @account_type,
      @description, @notes, @file_path, @invoice_id, @project_id, @ocr_raw, @payment_status, @document_date)
  `)
  const info = stmt.run(buildTransactionCreateRow(data))

  return db.prepare('SELECT * FROM transactions WHERE id = ?').get(info.lastInsertRowid)
}

const UPDATE_MUTABLE_FIELDS = new Set([
  'date',
  'amount',
  'type',
  'business_use_percent',
  'category_name',
  'is_deductible',
  'account_name',
  'account_type',
  'invoice_id',
  'project_id',
  'description',
  'notes',
  'file_path',
  'ocr_raw',
  'payment_status'
])

/**
 * The generic field update behind transactions:update: private bookings and direct income, plus
 * the receipt link the expense editor writes after saveExpense. Every year the row touches must
 * be open — its current payment date, its document date and, when the date changes, the new one —
 * so neither a closed year's booking nor a move into a closed year gets through this side door.
 */
export function updateTransaction(
  db: Database.Database,
  id: number,
  data: Partial<Transaction>
): unknown {
  const keys = Object.keys(data).filter((k) => UPDATE_MUTABLE_FIELDS.has(k))

  if (data.amount !== undefined) assertPositiveAmount(data.amount)
  if (data.business_use_percent !== undefined) assertBUP(data.business_use_percent)
  if (data.date !== undefined) assertIsoDate(data.date)
  if (
    data.payment_status !== undefined &&
    data.payment_status !== null &&
    !['paid', 'to_pay', 'overdue'].includes(data.payment_status)
  ) {
    throw new Error(`Invalid payment status: ${data.payment_status}`)
  }

  const current = db
    .prepare(
      'SELECT date, document_date, payment_status FROM transactions WHERE id = ? AND deleted_at IS NULL'
    )
    .get(id) as
    | { date: string; document_date: string | null; payment_status: string | null }
    | undefined

  // Retire the direct quick-status mutation specifically for the transition INTO 'paid': that
  // transition must capture a real payment date + account, which only transactions:recordPayment
  // does. Every other payment_status value/transition through this generic handler is unchanged.
  if (data.payment_status === 'paid' && current && current.payment_status !== 'paid') {
    throw new Error('Use transactions.recordPayment to mark an expense paid')
  }

  if (keys.length === 0) return db.prepare('SELECT * FROM transactions WHERE id = ?').get(id)

  if (current) {
    assertYearOpen(db, yearOf(current.date))
    if (current.document_date) assertYearOpen(db, yearOf(current.document_date))
    if (data.date !== undefined) assertYearOpen(db, yearOf(data.date))
  }

  const setClause = keys.map((k) => `${k} = @${k}`).join(', ')

  const stmt = db.prepare(`
    UPDATE transactions
    SET ${setClause}
    WHERE id = @id
      AND deleted_at IS NULL
  `)

  const safeData = Object.fromEntries(keys.map((k) => [k, (data as Record<string, unknown>)[k]]))
  const result = stmt.run({ ...safeData, id })
  if (result.changes === 0) {
    throw new Error('Transaction not found or already deleted.')
  }

  return db.prepare('SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL').get(id)
}

/** How many live bookings carry `categoryName`. Bookings store the name itself, so renaming a
 * category leaves them on the old one; the category sheet says so when this is above zero. */
export function countTransactionsInCategory(db: Database.Database, categoryName: string): number {
  const row = db
    .prepare(
      'SELECT COUNT(*) AS n FROM transactions WHERE category_name = ? AND deleted_at IS NULL'
    )
    .get(categoryName) as { n: number }
  return row.n
}

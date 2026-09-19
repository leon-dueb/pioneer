import assert from 'node:assert/strict'
import { test } from './cases'
import { buildIncomeRows } from '../../src/renderer/src/lib/income-list'
import type { Invoice, Transaction } from '../../src/shared/types'

function invoice(overrides: Partial<Invoice>): Invoice {
  return {
    id: 1,
    number: 'INV-2026-001',
    customer_id: 1,
    date: '2026-01-01',
    due_date: null,
    status: 'sent',
    total: 100,
    currency: 'CHF',
    description: null,
    notes: null,
    pdf_path: null,
    source: 'generated',
    external_number: null,
    file_sha256: null,
    content_revision: 1,
    pdf_revision: null,
    pdf_pending_path: null,
    pdf_pending_revision: null,
    project_id: null,
    created_at: '2026-01-01T00:00:00.000Z',
    deleted_at: null,
    ...overrides
  }
}

function transaction(overrides: Partial<Transaction>): Transaction {
  return {
    id: 1,
    date: '2026-01-01',
    amount: 100,
    type: 'income',
    business_use_percent: 100,
    category_name: null,
    is_deductible: 1,
    account_name: 'Geschäftskonto',
    account_type: 'business',
    invoice_id: null,
    project_id: null,
    description: null,
    notes: null,
    file_path: null,
    ocr_raw: null,
    payment_status: null,
    document_date: null,
    due_date: null,
    payment_date_inferred: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    deleted_at: null,
    ...overrides
  }
}

test('income-list: an invoice becomes an invoice-<id> keyed row', () => {
  const rows = buildIncomeRows([invoice({ id: 42 })], [])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].key, 'invoice-42')
  assert.equal(rows[0].kind, 'invoice')
})

test('income-list: a standalone income transaction (no invoice_id) becomes a transaction-<id> keyed row', () => {
  const rows = buildIncomeRows([], [transaction({ id: 7, type: 'income', invoice_id: null })])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].key, 'transaction-7')
  assert.equal(rows[0].kind, 'transaction')
})

test('income-list: a payment transaction linked to an invoice is excluded (already represented by the invoice)', () => {
  const rows = buildIncomeRows(
    [invoice({ id: 5 })],
    [transaction({ id: 9, type: 'income', invoice_id: 5 })]
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0].key, 'invoice-5')
})

test('income-list: expense/private transactions are never included even without an invoice_id', () => {
  const rows = buildIncomeRows(
    [],
    [
      transaction({ id: 1, type: 'expense', invoice_id: null }),
      transaction({ id: 2, type: 'private_einlage', invoice_id: null }),
      transaction({ id: 3, type: 'private_entnahme', invoice_id: null }),
      transaction({ id: 4, type: 'capital_expenditure', invoice_id: null })
    ]
  )
  assert.equal(rows.length, 0)
})

test('income-list: invoice-<id> and transaction-<id> keys never collide even with the same numeric id', () => {
  const rows = buildIncomeRows(
    [invoice({ id: 3 })],
    [transaction({ id: 3, type: 'income', invoice_id: null })]
  )
  const keys = rows.map((r) => r.key)
  assert.equal(new Set(keys).size, 2)
  assert.deepEqual(new Set(keys), new Set(['invoice-3', 'transaction-3']))
})

test('income-list: sorted by date descending', () => {
  const rows = buildIncomeRows(
    [invoice({ id: 1, date: '2026-01-05' }), invoice({ id: 2, date: '2026-03-01' })],
    [transaction({ id: 1, type: 'income', invoice_id: null, date: '2026-02-01' })]
  )
  assert.deepEqual(
    rows.map((r) => r.key),
    ['invoice-2', 'transaction-1', 'invoice-1']
  )
})

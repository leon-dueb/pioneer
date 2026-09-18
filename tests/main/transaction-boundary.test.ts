import assert from 'node:assert/strict'
import { test } from './cases'
import { buildTransactionCreateRow } from '../../src/main/lib/transaction-write'

test('transaction boundary defaults document_date to the write date and normalises nullable fields', () => {
  const row = buildTransactionCreateRow({
    date: '2026-03-05',
    amount: 42.5,
    type: 'expense',
    business_use_percent: 100,
    category_name: null,
    is_deductible: 1,
    account_name: null,
    account_type: 'business',
    invoice_id: null,
    project_id: null,
    description: null,
    notes: null,
    file_path: null,
    ocr_raw: null,
    payment_status: 'paid'
  })

  assert.equal(row.date, '2026-03-05')
  assert.equal(row.document_date, '2026-03-05')
  assert.equal(row.payment_status, 'paid')

  const withDefaults = buildTransactionCreateRow({
    date: '2026-03-06',
    amount: 1,
    type: 'income',
    business_use_percent: 100
  } as never)

  assert.equal(withDefaults.document_date, '2026-03-06')
  assert.equal(withDefaults.is_deductible, 1)
  assert.equal(withDefaults.payment_status, null)
})

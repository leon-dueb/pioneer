import assert from 'node:assert/strict'
import { test } from './cases'
import {
  canDeleteFromJournal,
  isUnpaid,
  journalArt,
  signedCents,
  sourceRoute
} from '../../src/renderer/src/lib/journal'
import type { Transaction } from '../../src/shared/types'

function booking(patch: Partial<Transaction>): Transaction {
  return {
    id: 7,
    date: '2026-03-04',
    amount: 120.5,
    type: 'expense',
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
    payment_status: 'paid',
    document_date: null,
    due_date: null,
    payment_date_inferred: 0,
    created_at: '2026-03-04',
    deleted_at: null,
    ...patch
  }
}

test('journal: money in is positive, money out negative', () => {
  assert.equal(signedCents(booking({ type: 'income' })), 12050)
  assert.equal(signedCents(booking({ type: 'private_einlage' })), 12050)
  assert.equal(signedCents(booking({ type: 'expense' })), -12050)
  assert.equal(signedCents(booking({ type: 'capital_expenditure' })), -12050)
  assert.equal(signedCents(booking({ type: 'private_entnahme' })), -12050)
})

test('journal: both private directions share the Art "private"', () => {
  assert.equal(journalArt(booking({ type: 'private_einlage' })), 'private')
  assert.equal(journalArt(booking({ type: 'private_entnahme' })), 'private')
  assert.equal(journalArt(booking({ type: 'capital_expenditure' })), 'capital_expenditure')
})

test('journal: invoice payments are not deleted from the journal', () => {
  assert.equal(canDeleteFromJournal(booking({ type: 'income', invoice_id: 3 })), false)
  assert.equal(canDeleteFromJournal(booking({ type: 'income' })), true)
  assert.equal(canDeleteFromJournal(booking({ type: 'private_entnahme' })), true)
})

test('journal: each booking opens its document', () => {
  assert.equal(
    sourceRoute(booking({ type: 'income', invoice_id: 3 })),
    '/invoices?select=invoice-3'
  )
  assert.equal(sourceRoute(booking({ type: 'income' })), '/invoices?select=transaction-7')
  assert.equal(sourceRoute(booking({ type: 'expense' })), '/expenses/7/edit')
  assert.equal(sourceRoute(booking({ type: 'capital_expenditure' })), '/expenses/7/edit')
  assert.equal(sourceRoute(booking({ type: 'private_einlage' })), null)
})

test('journal: only expenses waiting for payment are unpaid', () => {
  assert.equal(isUnpaid(booking({ payment_status: 'to_pay' })), true)
  assert.equal(isUnpaid(booking({ payment_status: 'overdue' })), true)
  assert.equal(isUnpaid(booking({ payment_status: 'paid' })), false)
  assert.equal(isUnpaid(booking({ payment_status: null })), false)
  assert.equal(isUnpaid(booking({ type: 'income', payment_status: 'to_pay' })), false)
})

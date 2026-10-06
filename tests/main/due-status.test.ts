import assert from 'node:assert/strict'
import { test } from './cases'
import {
  getInvoiceDisplayStatus,
  getPaymentDisplayStatus,
  isDueSoon
} from '../../src/renderer/src/lib/due-status'

const today = '2026-10-06'

test('isDueSoon covers today through seven days ahead, nothing past or beyond', () => {
  assert.equal(isDueSoon('2026-10-06', today), true)
  assert.equal(isDueSoon('2026-10-13', today), true)
  assert.equal(isDueSoon('2026-10-14', today), false)
  assert.equal(isDueSoon('2026-10-05', today), false)
  assert.equal(isDueSoon(null, today), false)
  assert.equal(isDueSoon(undefined, today), false)
})

test('isDueSoon crosses month and year ends', () => {
  assert.equal(isDueSoon('2027-01-02', '2026-12-28'), true)
  assert.equal(isDueSoon('2027-01-04', '2026-12-28'), true)
  assert.equal(isDueSoon('2027-01-05', '2026-12-28'), false)
})

test('getInvoiceDisplayStatus marks open invoices due within the week as due_soon', () => {
  assert.equal(
    getInvoiceDisplayStatus({ status: 'sent', due_date: '2026-10-10' }, today),
    'due_soon'
  )
  assert.equal(getInvoiceDisplayStatus({ status: 'sent', due_date: '2026-10-30' }, today), 'sent')
  assert.equal(getInvoiceDisplayStatus({ status: 'sent', due_date: null }, today), 'sent')
})

test('getInvoiceDisplayStatus keeps overdue ahead of due_soon and leaves closed states alone', () => {
  assert.equal(
    getInvoiceDisplayStatus({ status: 'sent', due_date: '2026-10-01' }, today),
    'overdue'
  )
  assert.equal(getInvoiceDisplayStatus({ status: 'paid', due_date: '2026-10-08' }, today), 'paid')
  assert.equal(getInvoiceDisplayStatus({ status: 'draft', due_date: '2026-10-08' }, today), 'draft')
  assert.equal(
    getInvoiceDisplayStatus({ status: 'cancelled', due_date: '2026-10-08' }, today),
    'cancelled'
  )
})

test('getPaymentDisplayStatus marks unpaid expenses due within the week as due_soon', () => {
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'to_pay', due_date: '2026-10-07' }, today),
    'due_soon'
  )
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'open', due_date: '2026-10-13' }, today),
    'due_soon'
  )
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'to_pay', due_date: '2026-11-30' }, today),
    'to_pay'
  )
})

test('getPaymentDisplayStatus keeps overdue, paid and legacy null as they are', () => {
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'overdue', due_date: '2026-10-07' }, today),
    'overdue'
  )
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'paid', due_date: '2026-10-07' }, today),
    'paid'
  )
  assert.equal(getPaymentDisplayStatus({ payment_status: null, due_date: null }, today), 'paid')
})

test('getPaymentDisplayStatus marks unpaid expenses past their due date as overdue', () => {
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'to_pay', due_date: '2026-10-05' }, today),
    'overdue'
  )
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'open', due_date: '2026-01-31' }, today),
    'overdue'
  )
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'to_pay', due_date: today }, today),
    'due_soon'
  )
  assert.equal(
    getPaymentDisplayStatus({ payment_status: 'paid', due_date: '2026-10-05' }, today),
    'paid'
  )
})

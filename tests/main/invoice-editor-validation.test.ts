import assert from 'node:assert/strict'
import { test } from './cases'
import {
  canSaveInvoiceEditor,
  cleanInvoiceLines,
  computeInvoiceTotal,
  type InvoiceLineDraft
} from '../../src/renderer/src/lib/invoice-editor-validation'

const line = (over: Partial<InvoiceLineDraft>): InvoiceLineDraft => ({
  description: 'Arbeit',
  quantity: 1,
  unit: 'h',
  unit_price: 100,
  ...over
})

test('invoice-editor-validation: cleanInvoiceLines drops blank-description rows', () => {
  const cleaned = cleanInvoiceLines([line({ description: '  ' }), line({ description: 'Konzept' })])
  assert.equal(cleaned.length, 1)
  assert.equal(cleaned[0].description, 'Konzept')
})

test('invoice-editor-validation: computeInvoiceTotal sums quantity * unit_price, rounded to cents', () => {
  const total = computeInvoiceTotal([
    line({ quantity: 2, unit_price: 33.333 }),
    line({ quantity: 1, unit_price: 10 })
  ])
  assert.equal(total, 76.67)
})

test('invoice-editor-validation: a zero-price informational line is allowed and does not block saving', () => {
  const check = canSaveInvoiceEditor({
    customerId: 1,
    date: '2026-01-01',
    lines: [
      line({ description: 'Gratis-Beratung', quantity: 1, unit_price: 0 }),
      line({ quantity: 1, unit_price: 50 })
    ]
  })
  assert.deepEqual(check, { ok: true })
})

test('invoice-editor-validation: a total of zero (only zero-price lines) is rejected — positive total required', () => {
  const check = canSaveInvoiceEditor({
    customerId: 1,
    date: '2026-01-01',
    lines: [line({ description: 'Gratis', quantity: 1, unit_price: 0 })]
  })
  assert.equal(check.ok, false)
})

test('invoice-editor-validation: no customer selected is rejected (never preselect an arbitrary customer)', () => {
  const check = canSaveInvoiceEditor({ customerId: null, date: '2026-01-01', lines: [line({})] })
  assert.equal(check.ok, false)
})

test('invoice-editor-validation: no date is rejected', () => {
  const check = canSaveInvoiceEditor({ customerId: 1, date: '', lines: [line({})] })
  assert.equal(check.ok, false)
})

test('invoice-editor-validation: no non-blank lines at all is rejected', () => {
  const check = canSaveInvoiceEditor({
    customerId: 1,
    date: '2026-01-01',
    lines: [line({ description: '   ' })]
  })
  assert.equal(check.ok, false)
})

import assert from 'node:assert/strict'
import { test } from './cases'
import { restoredRoute, trashArt } from '../../src/renderer/src/lib/trash'

test('trashArt names bookings by their type and everything else by its kind', () => {
  assert.equal(trashArt({ kind: 'transaction', transactionType: 'expense' }), 'Ausgabe')
  assert.equal(trashArt({ kind: 'transaction', transactionType: 'income' }), 'Einnahme')
  assert.equal(trashArt({ kind: 'transaction', transactionType: null }), 'Buchung')
  assert.equal(trashArt({ kind: 'invoice', transactionType: null }), 'Rechnung')
  assert.equal(trashArt({ kind: 'timeEntry', transactionType: null }), 'Zeiteintrag')
})

test('restoredRoute points each restored record at the view that shows it', () => {
  const entry = (
    kind: Parameters<typeof restoredRoute>[0]['kind'],
    transactionType: Parameters<typeof restoredRoute>[0]['transactionType'] = null
  ): Parameters<typeof restoredRoute>[0] => ({ kind, entityId: '7', transactionType })
  assert.deepEqual(restoredRoute(entry('invoice')), {
    path: '/invoices',
    query: { select: 'invoice-7' }
  })
  assert.deepEqual(restoredRoute(entry('asset')), { path: '/assets', query: { select: '7' } })
  assert.equal(restoredRoute(entry('transaction', 'expense')), '/expenses/7/edit')
  assert.equal(restoredRoute(entry('transaction', 'capital_expenditure')), '/expenses/7/edit')
  assert.deepEqual(restoredRoute(entry('transaction', 'income')), {
    path: '/invoices',
    query: { select: 'transaction-7' }
  })
  assert.equal(restoredRoute(entry('transaction', 'private_entnahme')), '/transactions')
  assert.equal(restoredRoute(entry('timeEntry')), '/time-tracking/7/edit')
  assert.equal(restoredRoute(entry('transaction')), null)
})

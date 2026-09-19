import assert from 'node:assert/strict'
import { test } from './cases'
import { resolveImportOutcome } from '../../src/renderer/src/lib/import-outcome'
import type { Invoice } from '../../src/shared/types'
import type { ImportIncomeResult, TrashItem } from '../../src/shared/contracts'

function trashItem(overrides: Partial<TrashItem>): TrashItem {
  return {
    batchId: 'batch-1',
    kind: 'invoice',
    entityId: '1',
    label: 'INV-2026-001',
    deletedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  }
}

test('import-outcome: a fresh import navigates straight to the new invoice', () => {
  const result: ImportIncomeResult = { kind: 'created', invoice: { id: 11 } as Invoice }
  const outcome = resolveImportOutcome(result, [])
  assert.deepEqual(outcome, { kind: 'created', invoiceId: 11 })
})

test('import-outcome: a duplicate of an active invoice navigates to it directly', () => {
  const result: ImportIncomeResult = { kind: 'duplicate', invoiceId: 22, deleted: false }
  const outcome = resolveImportOutcome(result, [])
  assert.deepEqual(outcome, { kind: 'duplicate-active', invoiceId: 22 })
})

test('import-outcome: a duplicate of a soft-deleted invoice with a matching trash batch offers restore', () => {
  const result: ImportIncomeResult = { kind: 'duplicate', invoiceId: 33, deleted: true }
  const trashItems = [trashItem({ kind: 'invoice', entityId: '33', batchId: 'batch-xyz' })]
  const outcome = resolveImportOutcome(result, trashItems)
  assert.deepEqual(outcome, {
    kind: 'duplicate-deleted-restorable',
    invoiceId: 33,
    batchId: 'batch-xyz'
  })
})

test('import-outcome: a duplicate of a soft-deleted invoice with NO matching trash batch cannot offer restore', () => {
  const result: ImportIncomeResult = { kind: 'duplicate', invoiceId: 44, deleted: true }
  const outcome = resolveImportOutcome(result, [])
  assert.deepEqual(outcome, { kind: 'duplicate-deleted-unrestorable', invoiceId: 44 })
})

test('import-outcome: trash entries for a different kind or a different invoice id are never matched', () => {
  const result: ImportIncomeResult = { kind: 'duplicate', invoiceId: 55, deleted: true }
  const trashItems = [
    trashItem({ kind: 'transaction', entityId: '55', batchId: 'wrong-kind' }),
    trashItem({ kind: 'invoice', entityId: '999', batchId: 'wrong-id' })
  ]
  const outcome = resolveImportOutcome(result, trashItems)
  assert.deepEqual(outcome, { kind: 'duplicate-deleted-unrestorable', invoiceId: 55 })
})

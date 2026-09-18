import assert from 'node:assert/strict'
import { test } from './cases'
import { validateLegacyInvoiceSource } from '../../src/main/lib/invoice-write-validation'

test('invoice boundary defaults legacy creates to generated and rejects unsupported sources', () => {
  assert.equal(validateLegacyInvoiceSource(undefined), 'generated')
  assert.equal(validateLegacyInvoiceSource('imported'), 'imported')
  assert.throws(() => validateLegacyInvoiceSource('manual'), /generated or imported/)
})

import type { InvoiceSource } from '../../shared/contracts'
import { assertInvoiceSource } from './validation'

/** Validates the only new invoice field accepted by the legacy generic writer. */
export function validateLegacyInvoiceSource(source: unknown): InvoiceSource {
  if (source === undefined || source === null) return 'generated'
  assertInvoiceSource(source as InvoiceSource)
  return source as InvoiceSource
}

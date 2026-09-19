// Task 9 (Pioneer refinement): pure decision logic for what the PDF-import UI should do with an
// `ImportIncomeResult` (src/shared/contracts.ts). Extracted so the duplicate/restore branching is
// testable without a component-rendering harness — see tests/main/import-outcome.test.ts.
import type { ImportIncomeResult, TrashItem } from '../../../shared/contracts'

export type ImportOutcome =
  | { kind: 'created'; invoiceId: number }
  | { kind: 'duplicate-active'; invoiceId: number }
  | { kind: 'duplicate-deleted-restorable'; invoiceId: number; batchId: string }
  | { kind: 'duplicate-deleted-unrestorable'; invoiceId: number }

/**
 * `importPdf`'s SHA-256 dedup (income-import.ts) returns only `{invoiceId, deleted}` on a
 * duplicate — no batchId, which `trash.restore` needs. This resolves that gap by matching the
 * invoice against a `trash.list()` snapshot:
 *  - not a duplicate at all -> 'created', navigate to the new invoice.
 *  - duplicate of an active (non-deleted) invoice -> 'duplicate-active', navigate to it.
 *  - duplicate of a soft-deleted invoice with a matching trash batch -> offer restore.
 *  - duplicate of a soft-deleted invoice with NO matching trash batch (e.g. a legacy delete
 *    recorded before Task 6's deletion_batches tracking existed) -> can't safely offer a restore
 *    button that would fail; point the user at Papierkorb instead.
 */
export function resolveImportOutcome(
  result: ImportIncomeResult,
  trashItems: TrashItem[]
): ImportOutcome {
  if (result.kind === 'created') {
    return { kind: 'created', invoiceId: result.invoice.id }
  }

  if (!result.deleted) {
    return { kind: 'duplicate-active', invoiceId: result.invoiceId }
  }

  const match = trashItems.find(
    (item) => item.kind === 'invoice' && item.entityId === String(result.invoiceId)
  )

  if (match) {
    return {
      kind: 'duplicate-deleted-restorable',
      invoiceId: result.invoiceId,
      batchId: match.batchId
    }
  }

  return { kind: 'duplicate-deleted-unrestorable', invoiceId: result.invoiceId }
}

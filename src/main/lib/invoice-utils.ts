import { getDB } from '../db'

export function recalculateInvoiceTotal(invoiceId: number): number {
  const db = getDB()
  const row = db
    .prepare(
      `
      SELECT ROUND(COALESCE(SUM(quantity * unit_price), 0), 2) as total
      FROM invoice_items
      WHERE invoice_id = ?
        AND deleted_at IS NULL
    `
    )
    .get(invoiceId) as { total?: number } | undefined

  const total = row?.total ?? 0
  db.prepare('UPDATE invoices SET total = ? WHERE id = ?').run(total, invoiceId)
  return total
}

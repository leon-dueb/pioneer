import type Database from 'better-sqlite3'
import type { InvoiceStatus } from '../../shared/types'
import { getDB } from '../db'

const ALLOWED_INVOICE_STATUS_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  draft: ['sent', 'cancelled'],
  sent: ['paid', 'cancelled'],
  paid: [],
  cancelled: ['draft']
}

export function assertInvoiceStatusTransition(current: InvoiceStatus, next: InvoiceStatus): void {
  if (current === next) return
  if (!ALLOWED_INVOICE_STATUS_TRANSITIONS[current].includes(next)) {
    throw new Error(`Invalid invoice status transition: ${current} -> ${next}`)
  }
}

/** Every write that changes what the rendered PDF would show must call this so Task 3's
 * ensureCurrentPdf knows to regenerate — regardless of which write path (legacy fragmented
 * invoiceItems.* calls or the new atomic save) made the change. */
export function bumpInvoiceContentRevision(db: Database.Database, invoiceId: number): void {
  db.prepare('UPDATE invoices SET content_revision = content_revision + 1 WHERE id = ?').run(
    invoiceId
  )
}

export function extractInvoiceYear(dateString: string): number {
  const year = Number.parseInt(dateString.slice(0, 4), 10)
  if (!Number.isFinite(year)) {
    throw new Error('Invalid invoice date for number generation')
  }
  return year
}

/**
 * `ORDER BY number DESC LIMIT 1` compares numbers as strings, so once a year passes 999
 * invoices 'INV-2026-1000' sorts *before* 'INV-2026-999' ('1' < '9') and allocation would loop
 * back to a value that already exists. Fetch every number for the year and compare the
 * sequence numerically instead.
 */
export function nextInvoiceNumber(db: Database.Database, year: number): string {
  const rows = db
    .prepare('SELECT number FROM invoices WHERE number LIKE ?')
    .all(`INV-${year}-%`) as Array<{
    number: string
  }>

  let maxSeq = 0
  for (const row of rows) {
    const match = row.number.match(/^INV-\d{4}-(\d+)$/)
    if (!match) continue
    const seq = Number.parseInt(match[1], 10)
    if (Number.isFinite(seq) && seq > maxSeq) {
      maxSeq = seq
    }
  }

  return `INV-${year}-${String(maxSeq + 1).padStart(3, '0')}`
}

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

import type Database from 'better-sqlite3'
import type { AccountType, InvoiceStatus, Settings } from '../../shared/types'

/** Mirrors PaymentDialog.vue's former client-side chain so historical and new payment
 * transactions share the same account_name: default-of-type, else first-of-type, else a
 * hardcoded fallback name. */
export function resolveAccountForPayment(
  accounts: Settings['accounts'],
  accountChoice: AccountType
): { name: string; type: AccountType } {
  const ofType = accounts.filter((account) => account.type === accountChoice)
  const resolved = ofType.find((account) => account.is_default) ?? ofType[0]
  if (resolved) {
    return { name: resolved.name, type: accountChoice }
  }
  return {
    name: accountChoice === 'private' ? 'Privatkonto' : 'Geschäftskonto',
    type: accountChoice
  }
}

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
 *
 * `prefix` defaults to 'INV' for generated invoices; imported income uses 'IMP' so its internal
 * numbering never collides with or is confused for a generated invoice's own number.
 */
export function nextInvoiceNumber(db: Database.Database, year: number, prefix = 'INV'): string {
  const rows = db
    .prepare('SELECT number FROM invoices WHERE number LIKE ?')
    .all(`${prefix}-${year}-%`) as Array<{
    number: string
  }>

  const pattern = new RegExp(`^${prefix}-\\d{4}-(\\d+)$`)
  let maxSeq = 0
  for (const row of rows) {
    const match = row.number.match(pattern)
    if (!match) continue
    const seq = Number.parseInt(match[1], 10)
    if (Number.isFinite(seq) && seq > maxSeq) {
      maxSeq = seq
    }
  }

  return `${prefix}-${year}-${String(maxSeq + 1).padStart(3, '0')}`
}

export function recalculateInvoiceTotal(db: Database.Database, invoiceId: number): number {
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

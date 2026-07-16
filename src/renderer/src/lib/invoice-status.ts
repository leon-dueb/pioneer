/**
 * Computes the effective status of an invoice, accounting for overdue detection.
 *
 * An invoice is considered "overdue" when it is still marked as "sent" but its
 * due date has already passed. This uses an ISO string comparison (YYYY-MM-DD)
 * rather than comparing Date objects, since Date-based comparisons are
 * timezone-sensitive and can flip an invoice to overdue mid-afternoon on its
 * due date rather than the day after.
 */
export function getEffectiveInvoiceStatus(
  invoice: { status: string; due_date?: string | null },
  todayIso: string = new Date().toISOString().slice(0, 10)
): string {
  if (invoice.status === 'sent' && invoice.due_date && invoice.due_date < todayIso) {
    return 'overdue'
  }
  return invoice.status
}

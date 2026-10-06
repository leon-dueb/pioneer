import { getEffectiveInvoiceStatus } from './invoice-status'

/** How far ahead an open item counts as "Fällig bald". */
export const DUE_SOON_DAYS = 7

function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * True when the due date falls between today and DUE_SOON_DAYS from now, both inclusive. A past
 * due date is not "soon" but overdue, so it never counts here. ISO string comparison, like
 * getEffectiveInvoiceStatus, so the result can't flip with the time zone.
 */
export function isDueSoon(
  dueDate: string | null | undefined,
  todayIso: string,
  days: number = DUE_SOON_DAYS
): boolean {
  if (!dueDate) return false
  return dueDate >= todayIso && dueDate <= addDaysIso(todayIso, days)
}

/**
 * The status an invoice shows in a pill: the effective status, plus the derived 'due_soon' for an
 * open (sent) invoice due within the week. Overdue always wins. Display only; actions and filters
 * keep using getEffectiveInvoiceStatus.
 */
export function getInvoiceDisplayStatus(
  invoice: { status: string; due_date?: string | null },
  todayIso: string = new Date().toISOString().slice(0, 10)
): string {
  const effective = getEffectiveInvoiceStatus(invoice, todayIso)
  if (effective === 'sent' && isDueSoon(invoice.due_date, todayIso)) return 'due_soon'
  return effective
}

/**
 * The payment status an expense shows in a pill: the stored status (null means legacy paid), or
 * 'due_soon' while it is still unpaid and due within the week. A stored 'overdue' always wins.
 */
export function getPaymentDisplayStatus(
  transaction: { payment_status?: string | null; due_date?: string | null },
  todayIso: string = new Date().toISOString().slice(0, 10)
): string {
  const status = transaction.payment_status || 'paid'
  if ((status === 'to_pay' || status === 'open') && isDueSoon(transaction.due_date, todayIso)) {
    return 'due_soon'
  }
  return status
}

// The journal (Buchungen): how a transaction reads as a booking. Pure, so it runs in the tests.
import type { Transaction } from '../../../shared/types'
import { toCents } from './list-state'

/** The Art filter: the two private directions share one segment. */
export type JournalArt = 'income' | 'expense' | 'capital_expenditure' | 'private'

export const JOURNAL_ART_LABELS: Record<JournalArt, string> = {
  income: 'Einnahmen',
  expense: 'Ausgaben',
  capital_expenditure: 'Investitionen',
  private: 'Privat'
}

type Booking = Pick<
  Transaction,
  'id' | 'type' | 'amount' | 'invoice_id' | 'account_type' | 'payment_status'
>

export function journalArt(booking: Pick<Transaction, 'type'>): JournalArt {
  return booking.type === 'private_einlage' || booking.type === 'private_entnahme'
    ? 'private'
    : booking.type
}

export function isPrivateBooking(booking: Pick<Transaction, 'type'>): boolean {
  return journalArt(booking) === 'private'
}

/** Money into the business is positive (income, deposits); everything going out is negative. */
export function signedCents(booking: Pick<Transaction, 'type' | 'amount'>): number {
  const cents = toCents(booking.amount)
  return booking.type === 'income' || booking.type === 'private_einlage' ? cents : -cents
}

export function accountLabel(booking: Pick<Transaction, 'account_type'>): string {
  if (booking.account_type === 'private') return 'Privat'
  if (booking.account_type === 'business') return 'Geschäft'
  return ''
}

/** An expense or investment still waiting for its payment. */
export function isUnpaid(booking: Pick<Transaction, 'type' | 'payment_status'>): boolean {
  return (
    (booking.type === 'expense' || booking.type === 'capital_expenditure') &&
    (booking.payment_status === 'to_pay' || booking.payment_status === 'overdue')
  )
}

/**
 * Whether ⌫ may delete the booking from the journal. An invoice payment can't: deleting it would
 * quietly reopen the invoice, so it is undone in the invoice ("Zahlung rückgängig machen").
 */
export function canDeleteFromJournal(booking: Pick<Transaction, 'invoice_id'>): boolean {
  return booking.invoice_id == null
}

/** Where a booking's document is edited; private bookings have none (they open the sheet). */
export function sourceRoute(booking: Booking): string | null {
  if (booking.type === 'income') {
    return booking.invoice_id != null
      ? `/invoices?select=invoice-${booking.invoice_id}`
      : `/invoices?select=transaction-${booking.id}`
  }
  if (booking.type === 'expense' || booking.type === 'capital_expenditure') {
    return `/expenses/${booking.id}/edit`
  }
  return null
}

// Pure helpers for the Papierkorb: what kind of record an entry is, and where it lives once
// restored.
import type { RouteLocationRaw } from 'vue-router'
import type { TrashItem, TrashKind } from '../../../shared/contracts'
import type { TransactionType } from '../../../shared/types'

const KIND_LABELS: Record<TrashKind, string> = {
  invoice: 'Rechnung',
  transaction: 'Buchung',
  asset: 'Anlage',
  customer: 'Kunde',
  timeEntry: 'Zeiteintrag',
  template: 'Rechnungsvorlage'
}

const BOOKING_LABELS: Record<TransactionType, string> = {
  income: 'Einnahme',
  expense: 'Ausgabe',
  capital_expenditure: 'Investition',
  private_einlage: 'Privateinlage',
  private_entnahme: 'Privatentnahme'
}

type Entry = Pick<TrashItem, 'kind' | 'entityId' | 'transactionType'>

/** "Ausgabe", "Rechnung", "Kunde", …: bookings by their type, everything else by its kind. */
export function trashArt(item: Pick<TrashItem, 'kind' | 'transactionType'>): string {
  if (item.kind === 'transaction' && item.transactionType) {
    return BOOKING_LABELS[item.transactionType] ?? KIND_LABELS.transaction
  }
  return KIND_LABELS[item.kind]
}

/** Where to find the record after restoring it; null when no view shows it on its own. */
export function restoredRoute(item: Entry): RouteLocationRaw | null {
  const id = item.entityId
  switch (item.kind) {
    case 'invoice':
      return { path: '/invoices', query: { select: `invoice-${id}` } }
    case 'asset':
      return { path: '/assets', query: { select: id } }
    case 'customer':
      return '/customers'
    case 'timeEntry':
      return `/time-tracking/${id}/edit`
    case 'template':
      return '/invoices/templates'
    case 'transaction':
      switch (item.transactionType) {
        case 'expense':
        case 'capital_expenditure':
          return `/expenses/${id}/edit`
        case 'income':
          return { path: '/invoices', query: { select: `transaction-${id}` } }
        case 'private_einlage':
        case 'private_entnahme':
          return '/transactions'
        default:
          return null
      }
  }
}

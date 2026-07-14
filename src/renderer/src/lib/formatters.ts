export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value)
}

export function formatCurrencyWhole(value: number): string {
  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(Math.round(value))
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('de-CH')
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-'
  return new Date(value).toLocaleString('de-CH')
}

export function formatTransactionType(type: string): string {
  return transactionTypeLabel[type] ?? type
}

export type BadgeVariant = 'success' | 'danger' | 'warning' | 'info' | 'neutral'

export const transactionTypeLabel: Record<string, string> = {
  income: 'Einnahme',
  expense: 'Ausgabe',
  capital_expenditure: 'Investition',
  private_einlage: 'Privateinlage',
  private_entnahme: 'Privatentnahme'
}

export const transactionTypeColor: Record<string, BadgeVariant> = {
  income: 'success',
  expense: 'danger',
  capital_expenditure: 'info',
  private_einlage: 'neutral',
  private_entnahme: 'neutral'
}

export const PAYMENT_STATUS_OPTIONS: { value: string; label: string; variant: BadgeVariant }[] = [
  { value: 'open', label: 'Offen', variant: 'neutral' },
  { value: 'to_pay', label: 'Zu bezahlen', variant: 'warning' },
  { value: 'overdue', label: 'Überfällig', variant: 'danger' },
  { value: 'paid', label: 'Bezahlt', variant: 'success' }
]

export const invoiceStatusLabel: Record<string, string> = {
  draft: 'Entwurf',
  sent: 'Offen',
  overdue: 'Überfällig',
  paid: 'Bezahlt',
  cancelled: 'Storniert'
}

export const invoiceStatusVariant: Record<string, BadgeVariant> = {
  draft: 'neutral',
  sent: 'info',
  overdue: 'danger',
  paid: 'success',
  cancelled: 'neutral'
}

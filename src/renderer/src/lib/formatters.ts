const THOUSANDS_SEPARATOR = '\u2019'
const MINUS = '\u2212'

const amountFormat = new Intl.NumberFormat('de-CH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

const wholeFormat = new Intl.NumberFormat('de-CH', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
})

function formatSwissNumber(format: Intl.NumberFormat, value: number): string {
  const digits = format
    .formatToParts(Math.abs(value))
    .map((part) => {
      if (part.type === 'group') return THOUSANDS_SEPARATOR
      if (part.type === 'decimal') return '.'
      return part.value
    })
    .join('')
  return value < 0 && /[1-9]/.test(digits) ? `${MINUS}${digits}` : digits
}

export function formatAmount(value: number): string {
  return formatSwissNumber(amountFormat, value)
}

export function formatAmountWhole(value: number): string {
  return formatSwissNumber(wholeFormat, Math.round(value))
}

export function formatCurrency(value: number): string {
  return `CHF ${formatAmount(value)}`
}

export function formatCurrencyWhole(value: number): string {
  return `CHF ${formatAmountWhole(value)}`
}

export function formatHours(minutes: number): string {
  return `${formatSwissNumber(amountFormat, minutes / 60)} h`
}

export function formatIban(value: string | null | undefined): string {
  if (!value) return ''
  return value
    .replace(/\s+/g, '')
    .toUpperCase()
    .replace(/(.{4})(?=.)/g, '$1 ')
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function parseDate(value: string): Date {
  const match = ISO_DATE.exec(value)
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return new Date(value)
}

const pad = (value: number): string => String(value).padStart(2, '0')

function formatDateParts(date: Date): string {
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-'
  const date = parseDate(value)
  if (Number.isNaN(date.getTime())) return String(date)
  return formatDateParts(date)
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-'
  const date = parseDate(value)
  if (Number.isNaN(date.getTime())) return String(date)
  return `${formatDateParts(date)}, ${pad(date.getHours())}:${pad(date.getMinutes())}`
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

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
  const labels: Record<string, string> = {
    income: 'Einnahme',
    expense: 'Ausgabe',
    capital_expenditure: 'Investition',
    private_einlage: 'Privateinlage',
    private_entnahme: 'Privatentnahme'
  }
  return labels[type] ?? type
}

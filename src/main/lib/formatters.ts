export function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function roundWhole(value: number): number {
  return Math.round(value)
}

export function parseYear(date: string): number {
  return Number.parseInt(date.slice(0, 4), 10)
}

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
  }).format(roundWhole(value))
}

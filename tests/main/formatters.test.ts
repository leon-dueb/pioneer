import assert from 'node:assert/strict'
import { test } from './cases'
import {
  formatAmount,
  formatAmountWhole,
  formatCurrency,
  formatCurrencyWhole,
  formatDate,
  formatDateTime,
  formatHours,
  formatIban
} from '../../src/renderer/src/lib/formatters'

// Design system, "Numbers": `CHF 12’480.50`, U+2019 thousands separator,
// point decimal, always two decimals, true minus U+2212, dates `30.10.2026`,
// IBANs grouped in fours.

test('formatCurrency formats positive amounts the Swiss way', () => {
  assert.equal(formatCurrency(12480.5), 'CHF 12’480.50')
  assert.equal(formatCurrency(1000), 'CHF 1’000.00')
  assert.equal(formatCurrency(999.99), 'CHF 999.99')
  assert.equal(formatCurrency(0.5), 'CHF 0.50')
})

test('formatCurrency uses a true minus directly before the digits', () => {
  assert.equal(formatCurrency(-1250), 'CHF −1’250.00')
  assert.ok(!formatCurrency(-1250).includes('-'))
})

test('formatCurrency renders zero and negative zero without a sign', () => {
  assert.equal(formatCurrency(0), 'CHF 0.00')
  assert.equal(formatCurrency(-0), 'CHF 0.00')
  assert.equal(formatCurrency(-0.004), 'CHF 0.00')
})

test('formatCurrency rounds like Intl (1.005 becomes 1.01 in V8)', () => {
  assert.equal(formatCurrency(1.005), 'CHF 1.01')
  assert.equal(formatCurrency(2.675), 'CHF 2.68')
  assert.equal(formatCurrency(999.995), 'CHF 1’000.00')
  assert.equal(formatCurrency(-1.005), 'CHF −1.01')
})

test('formatCurrency groups large numbers with U+2019 only', () => {
  assert.equal(formatCurrency(1234567.89), 'CHF 1’234’567.89')
  assert.equal(formatCurrency(1e12), 'CHF 1’000’000’000’000.00')
  assert.equal(formatCurrency(-9876543.21), 'CHF −9’876’543.21')
  assert.doesNotMatch(formatCurrency(1234567.89), /['\u02BC\u00A0\u202F]/)
})

test('formatCurrency keeps its previous handling of null, undefined and NaN', () => {
  assert.equal(formatCurrency(null as unknown as number), 'CHF 0.00')
  assert.equal(formatCurrency(undefined as unknown as number), 'CHF NaN')
  assert.equal(formatCurrency(Number.NaN), 'CHF NaN')
})

test('formatAmount omits the currency', () => {
  assert.equal(formatAmount(12480.5), '12’480.50')
  assert.equal(formatAmount(-1250), '−1’250.00')
  assert.equal(formatAmount(-0), '0.00')
})

test('formatCurrencyWhole rounds to whole francs with the same rules', () => {
  assert.equal(formatCurrencyWhole(8380.4), 'CHF 8’380')
  assert.equal(formatCurrencyWhole(8380.5), 'CHF 8’381')
  assert.equal(formatCurrencyWhole(-1250.6), 'CHF −1’251')
  assert.equal(formatCurrencyWhole(-0.4), 'CHF 0')
  assert.equal(formatAmountWhole(1234567), '1’234’567')
})

test('formatDate pads day and month and keeps ISO dates in local time', () => {
  assert.equal(formatDate('2026-03-05'), '05.03.2026')
  assert.equal(formatDate('2026-12-31'), '31.12.2026')
  assert.equal(formatDate('2026-01-01'), '01.01.2026')
  assert.equal(formatDate(new Date(2026, 2, 5, 23, 30).toISOString()), '05.03.2026')
})

test('formatDate returns a dash for empty values', () => {
  assert.equal(formatDate(null), '-')
  assert.equal(formatDate(undefined), '-')
  assert.equal(formatDate(''), '-')
})

test('formatDateTime renders dd.mm.yyyy, hh:mm', () => {
  assert.equal(formatDateTime(new Date(2026, 2, 5, 14, 7).toISOString()), '05.03.2026, 14:07')
  assert.equal(formatDateTime('2026-03-05'), '05.03.2026, 00:00')
  assert.equal(formatDateTime(null), '-')
})

test('formatDateTime reads SQLite timestamps as UTC', () => {
  const utc = new Date(Date.UTC(2026, 9, 6, 22, 30)).toISOString()
  assert.equal(formatDateTime('2026-10-06 22:30:00'), formatDateTime(utc))
  assert.equal(formatDate('2026-10-06 22:30:00'), formatDate(utc))
})

test('formatIban groups in fours', () => {
  assert.equal(formatIban('CH9300762011623852957'), 'CH93 0076 2011 6238 5295 7')
  assert.equal(formatIban('ch93 0076 2011 6238 5295 7'), 'CH93 0076 2011 6238 5295 7')
  assert.equal(formatIban('CH930076'), 'CH93 0076')
  assert.equal(formatIban(null), '')
})

test('formatHours renders minutes as hours with two decimals', () => {
  assert.equal(formatHours(210), '3.50 h')
  assert.equal(formatHours(0), '0.00 h')
  assert.equal(formatHours(20), '0.33 h')
  assert.equal(formatHours(60000), '1’000.00 h')
})

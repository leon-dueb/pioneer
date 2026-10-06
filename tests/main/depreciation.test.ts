import assert from 'node:assert/strict'
import { test } from './cases'
import { calculateDepreciation, depreciationSchedule } from '../../src/shared/depreciation'
import type { Asset } from '../../src/shared/types'

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 1,
    name: 'Laptop',
    purchase_price: 3000,
    purchase_date: '2024-05-01',
    useful_life_years: 3,
    business_use_percent: 100,
    description: null,
    file_path: null,
    status: 'active',
    sold_at: null,
    sale_price: null,
    transaction_id: null,
    purchase_transaction_id: null,
    created_at: '2024-05-01 10:00:00',
    deleted_at: null,
    ...overrides
  }
}

test('depreciationSchedule runs from the purchase year through the year the book value hits zero', () => {
  assert.deepEqual(depreciationSchedule(asset()), [
    { year: 2024, depreciation: 1000, bookValue: 2000 },
    { year: 2025, depreciation: 1000, bookValue: 1000 },
    { year: 2026, depreciation: 1000, bookValue: 0 }
  ])
})

test('depreciationSchedule depreciates only the business share', () => {
  assert.deepEqual(
    depreciationSchedule(asset({ business_use_percent: 50 })).map((row) => row.depreciation),
    [500, 500, 500]
  )
})

test('depreciationSchedule books half a year in the sale year and stops there', () => {
  const sold = asset({ status: 'sold', sold_at: '2025-06-30', sale_price: 800 })
  assert.deepEqual(depreciationSchedule(sold), [
    { year: 2024, depreciation: 1000, bookValue: 2000 },
    { year: 2025, depreciation: 500, bookValue: 1500 }
  ])
})

test('calculateDepreciation counts the sale year as half a year in later years too', () => {
  const sold = asset({ status: 'sold', sold_at: '2025-06-30', sale_price: 800 })
  const saleYear = calculateDepreciation(sold, 2025)
  assert.equal(saleYear.priorTotal + saleYear.thisYear, 1500)
  const after = calculateDepreciation(sold, 2026)
  assert.equal(after.priorTotal, 1500)
  assert.equal(after.thisYear, 0)
  assert.equal(after.bookValue, 0)
})

test('depreciationSchedule keeps the centimes rounding leaves for one more year', () => {
  const rows = depreciationSchedule(asset({ purchase_price: 1000 }))
  assert.deepEqual(
    rows.map((row) => [row.year, row.depreciation, row.bookValue]),
    [
      [2024, 333.33, 666.67],
      [2025, 333.33, 333.34],
      [2026, 333.33, 0.01],
      [2027, 0.01, 0]
    ]
  )
})

test('depreciationSchedule matches calculateDepreciation year by year', () => {
  const cases = [
    asset(),
    asset({ purchase_price: 1234.56, useful_life_years: 4, business_use_percent: 70 }),
    asset({ status: 'sold', sold_at: '2024-11-01', sale_price: 0 }),
    asset({ status: 'sold', sold_at: '2029-03-01', sale_price: 100 })
  ]
  for (const entry of cases) {
    for (const row of depreciationSchedule(entry)) {
      const booked = calculateDepreciation(entry, row.year)
      assert.equal(row.depreciation, booked.thisYear, `${row.year} depreciation`)
      assert.equal(row.bookValue, booked.bookValue, `${row.year} book value`)
    }
  }
})

test('depreciationSchedule leaves out a sale after the asset was fully depreciated', () => {
  const sold = asset({ status: 'sold', sold_at: '2029-03-01', sale_price: 100 })
  assert.deepEqual(
    depreciationSchedule(sold).map((row) => row.year),
    [2024, 2025, 2026]
  )
})

import assert from 'node:assert/strict'
import { test } from './cases'
import { assetListStatus, parseChf, yearEndBookValue } from '../../src/renderer/src/lib/assets'

test('parseChf reads amounts the way people type them', () => {
  assert.equal(parseChf('1200'), 1200)
  assert.equal(parseChf("1'200.50"), 1200.5)
  assert.equal(parseChf('1’200,5'), 1200.5)
  assert.equal(parseChf('CHF 2’400.00'), 2400)
  assert.equal(parseChf(' 0 '), 0)
  assert.equal(parseChf('12.345'), null)
  assert.equal(parseChf('-5'), null)
  assert.equal(parseChf('abc'), null)
  assert.equal(parseChf(''), null)
})

test('assetListStatus calls sold and disposed assets retired', () => {
  assert.equal(assetListStatus({ status: 'active' }), 'active')
  assert.equal(assetListStatus({ status: 'sold' }), 'retired')
  assert.equal(assetListStatus({ status: 'disposed' }), 'retired')
})

test('yearEndBookValue is zero once the asset left the books, the booked value before', () => {
  const sold = {
    status: 'sold' as const,
    sold_at: '2026-04-30',
    purchase_date: '2024-02-01',
    book_value: 3045
  }
  assert.equal(yearEndBookValue(sold, 2026), 0)
  assert.equal(yearEndBookValue(sold, 2027), 0)
  assert.equal(yearEndBookValue(sold, 2025), 3045)
  const active = {
    status: 'active' as const,
    sold_at: null,
    purchase_date: '2026-03-01',
    book_value: 1200
  }
  assert.equal(yearEndBookValue(active, 2026), 1200)
  assert.equal(yearEndBookValue(active, 2025), 0, 'not bought yet')
})

import assert from 'node:assert/strict'
import { test } from './cases'
import { estimateAhvSelfEmployed, estimateFakThurgau } from '../../src/main/lib/ahv-rates'

test('ahv-rates: an unverified year returns an explicit unavailable estimate, not a guess', () => {
  const result = estimateAhvSelfEmployed(2019, 50000)
  assert.equal(result.available, false)
})

test('ahv-rates: 2026 profit at or below the sliding-scale floor pays the flat minimum', () => {
  const result = estimateAhvSelfEmployed(2026, 8000)
  assert.deepEqual(result, { available: true, rate: 0.05371, contribution: 530, atMinimum: true })
})

test('ahv-rates: 2026 profit above the ceiling pays the flat maximum rate', () => {
  const result = estimateAhvSelfEmployed(2026, 100000)
  assert.equal(result.available, true)
  if (result.available) {
    assert.equal(result.rate, 0.1)
    assert.equal(result.contribution, 10000)
    assert.equal(result.atMinimum, false)
  }
})

test('ahv-rates: 2026 profit inside the sliding scale interpolates between the min and max rate', () => {
  const midpoint = estimateAhvSelfEmployed(2026, 10100 + (60500 - 10100) / 2)
  assert.equal(midpoint.available, true)
  if (midpoint.available) {
    // Halfway through the scale, the rate must sit halfway between 5.371% and 10%.
    assert.ok(Math.abs(midpoint.rate - (0.05371 + 0.1) / 2) < 1e-9)
  }

  const lower = estimateAhvSelfEmployed(2026, 20000)
  const upper = estimateAhvSelfEmployed(2026, 40000)
  assert.equal(lower.available, true)
  assert.equal(upper.available, true)
  if (lower.available && upper.available) {
    assert.ok(lower.rate < upper.rate, 'the sliding scale must increase monotonically with income')
  }
})

test('ahv-rates: zero or negative profit owes nothing', () => {
  assert.deepEqual(estimateAhvSelfEmployed(2026, 0), {
    available: true,
    rate: 0,
    contribution: 0,
    atMinimum: false
  })
  assert.deepEqual(estimateAhvSelfEmployed(2026, -500), {
    available: true,
    rate: 0,
    contribution: 0,
    atMinimum: false
  })
})

test('ahv-rates: FAK is unavailable while disabled, regardless of a configured rate', () => {
  const result = estimateFakThurgau(2026, 50000, { enabled: false, ratePercent: 1.4 })
  assert.equal(result.available, false)
})

test('ahv-rates: FAK is unavailable when enabled but no rate has been configured yet', () => {
  const result = estimateFakThurgau(2026, 50000, { enabled: true, ratePercent: null })
  assert.equal(result.available, false)
})

test('ahv-rates: FAK computes from the exact configured rate once enabled and set', () => {
  const result = estimateFakThurgau(2026, 50000, { enabled: true, ratePercent: 1.4 })
  assert.deepEqual(result, { available: true, rate: 0.014, contribution: 700 })
})

test('ahv-rates: FAK owes nothing on zero or negative profit even when configured', () => {
  assert.deepEqual(estimateFakThurgau(2026, 0, { enabled: true, ratePercent: 1.4 }), {
    available: true,
    rate: 0.014,
    contribution: 0
  })
  assert.deepEqual(estimateFakThurgau(2026, -500, { enabled: true, ratePercent: 1.4 }), {
    available: true,
    rate: 0.014,
    contribution: 0
  })
})

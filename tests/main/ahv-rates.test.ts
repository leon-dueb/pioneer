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

test('ahv-rates: 2026 income inside the sinking scale takes its bracket rate on the whole income', () => {
  // Merkblatt 2.02 (Stand 1.1.2026), Ziffer 6: 38'000 to under 40'500 pays 6.728 %.
  assert.deepEqual(estimateAhvSelfEmployed(2026, 40000), {
    available: true,
    rate: 0.06728,
    contribution: 2691.2,
    atMinimum: false
  })
  // A bracket's lower bound belongs to it; the upper bound belongs to the next one.
  const atBound = estimateAhvSelfEmployed(2026, 40500)
  assert.equal(atBound.available && atBound.rate, 0.06976)
  const lastBracket = estimateAhvSelfEmployed(2026, 60499)
  assert.equal(lastBracket.available && lastBracket.rate, 0.09321)
  const full = estimateAhvSelfEmployed(2026, 60500)
  assert.equal(full.available && full.rate, 0.1)
  const first = estimateAhvSelfEmployed(2026, 10100)
  assert.deepEqual(first, {
    available: true,
    rate: 0.05371,
    contribution: 542.47,
    atMinimum: false
  })
})

test('ahv-rates: a loss or no profit still owes the 2026 minimum contribution', () => {
  for (const income of [0, -500, 10099]) {
    assert.deepEqual(estimateAhvSelfEmployed(2026, income), {
      available: true,
      rate: 0.05371,
      contribution: 530,
      atMinimum: true
    })
  }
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

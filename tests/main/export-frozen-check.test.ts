import assert from 'node:assert/strict'
import { test } from './cases'
import { detectFrozenMismatches } from '../../src/main/ipc/exports'

const baseFigures = {
  incomeTotal: 1000,
  deductibleExpensesGross: 200,
  privateNetMovement: 50,
  depreciationTotal: 100,
  formularGewinn: 700
}

type FrozenReport = {
  finalisedAt: string | null
  incomeCents: number
  expenseCents: number
  privateCents: number
  assetCents: number
  formCents: number
}

const frozenFromFigures = (finalisedAt: string | null): FrozenReport => ({
  finalisedAt,
  incomeCents: 100000,
  expenseCents: 20000,
  privateCents: 5000,
  assetCents: 10000,
  formCents: 70000
})

test('export frozen check: an unfinalised year returns null (nothing to compare)', () => {
  const result = detectFrozenMismatches(baseFigures, frozenFromFigures(null))
  assert.equal(result, null)
})

test('export frozen check: a finalised year with matching live figures returns an empty list', () => {
  const result = detectFrozenMismatches(baseFigures, frozenFromFigures('2027-01-01T00:00:00.000Z'))
  assert.deepEqual(result, [])
})

test('export frozen check: a finalised year whose live profit diverges from the frozen figure is reported', () => {
  const result = detectFrozenMismatches(
    { ...baseFigures, formularGewinn: 999 },
    frozenFromFigures('2027-01-01T00:00:00.000Z')
  )
  assert.ok(result !== null)
  assert.equal(result!.length, 1)
  assert.match(result![0], /Gewinn/)
})

test('export frozen check: multiple diverging figures are all reported, not just the first', () => {
  const result = detectFrozenMismatches(
    { ...baseFigures, incomeTotal: 1, depreciationTotal: 1 },
    frozenFromFigures('2027-01-01T00:00:00.000Z')
  )
  assert.ok(result !== null)
  assert.equal(result!.length, 2)
})

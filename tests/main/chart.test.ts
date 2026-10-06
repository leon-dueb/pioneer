import assert from 'node:assert/strict'
import { test } from './cases'
import { columnPath, niceCeil } from '../../src/renderer/src/lib/chart'

test('chart: the top gridline rounds up to a clean figure', () => {
  assert.equal(niceCeil(0), 0)
  assert.equal(niceCeil(-5), 0)
  assert.equal(niceCeil(336000), 400000)
  assert.equal(niceCeil(520000), 600000)
  assert.equal(niceCeil(240000), 250000)
  assert.equal(niceCeil(190000), 200000)
  assert.equal(niceCeil(100000), 100000)
  assert.equal(niceCeil(101), 200)
})

test('chart: a column is empty without height and never rounds past its own size', () => {
  assert.equal(columnPath(0, 12, 0, 120), '')
  assert.equal(
    columnPath(-13, 12, 50, 120),
    'M-13,120 V74 A4,4 0 0 1 -9,70 H-5 A4,4 0 0 1 -1,74 V120 Z'
  )
  assert.match(columnPath(0, 12, 2, 120), /A2,2/)
})

import assert from 'node:assert/strict'
import { test } from './cases'
import { todayIso } from '../../src/renderer/src/lib/dates'

test('todayIso uses the local calendar day, not the UTC one', () => {
  assert.equal(todayIso(new Date(2026, 9, 7, 0, 30)), '2026-10-07')
  assert.equal(todayIso(new Date(2026, 0, 1, 23, 59)), '2026-01-01')
})

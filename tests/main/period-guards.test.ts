import assert from 'node:assert/strict'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { isYearClosed, assertYearOpen, yearOf } from '../../src/main/services/period-guards'

test('period-guards: a year with no active year_end_reports row is open', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    assert.equal(isYearClosed(db, 2026), false)
    assert.doesNotThrow(() => assertYearOpen(db, 2026))
  })
})

test('period-guards: a year with an active finalised report is closed', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2025, 1, '{}')"
    ).run()

    assert.equal(isYearClosed(db, 2025), true)
    assert.throws(() => assertYearOpen(db, 2025), /2025|abgeschlossen/i)
    assert.equal(isYearClosed(db, 2026), false, 'other years are unaffected')
  })
})

test('period-guards: a superseded (reopened) report no longer closes the year', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json, superseded_at) VALUES (2025, 1, '{}', CURRENT_TIMESTAMP)"
    ).run()

    assert.equal(isYearClosed(db, 2025), false)
  })
})

test('period-guards: yearOf extracts the calendar year from an ISO date string', () => {
  assert.equal(yearOf('2026-03-05'), 2026)
  assert.equal(yearOf('2025-12-31'), 2025)
})

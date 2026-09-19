import assert from 'node:assert/strict'
import { test } from './cases'
import {
  centsToChf,
  groupYearEndRows,
  mergeOpenItems,
  resolveYearEndStatus
} from '../../src/renderer/src/composables/useReports'
import type { OpenReportRow, YearEndReportLine } from '../../src/shared/contracts'

// ─── centsToChf ──────────────────────────────────────────────────

test('centsToChf: converts integer Rappen to a CHF float', () => {
  assert.equal(centsToChf(123456), 1234.56)
  assert.equal(centsToChf(0), 0)
  assert.equal(centsToChf(-500), -5)
})

// ─── mergeOpenItems ──────────────────────────────────────────────

const income = (overrides: Partial<OpenReportRow> = {}): OpenReportRow => ({
  id: 'invoice:1',
  label: 'INV-2026-001 · Kunde A',
  amountCents: 10000,
  dueDate: null,
  ...overrides
})

const expense = (overrides: Partial<OpenReportRow> = {}): OpenReportRow => ({
  id: 'transaction:1',
  label: 'Miete',
  amountCents: 20000,
  dueDate: null,
  ...overrides
})

test('mergeOpenItems: tags each row with its kind', () => {
  const merged = mergeOpenItems([income()], [expense()])
  assert.equal(merged.length, 2)
  assert.equal(merged.find((row) => row.id === 'invoice:1')?.kind, 'income')
  assert.equal(merged.find((row) => row.id === 'transaction:1')?.kind, 'expense')
})

test('mergeOpenItems: sorts by due date ascending across both kinds', () => {
  const merged = mergeOpenItems(
    [income({ id: 'invoice:1', dueDate: '2026-03-01' })],
    [expense({ id: 'transaction:1', dueDate: '2026-01-15' })]
  )
  assert.deepEqual(
    merged.map((row) => row.id),
    ['transaction:1', 'invoice:1']
  )
})

test('mergeOpenItems: rows without a due date sort after rows with one', () => {
  const merged = mergeOpenItems(
    [income({ id: 'invoice:1', dueDate: null })],
    [expense({ id: 'transaction:1', dueDate: '2026-01-15' })]
  )
  assert.deepEqual(
    merged.map((row) => row.id),
    ['transaction:1', 'invoice:1']
  )
})

test('mergeOpenItems: rows without any due date fall back to alphabetical label order', () => {
  const merged = mergeOpenItems(
    [income({ id: 'invoice:2', label: 'Zebra', dueDate: null })],
    [expense({ id: 'transaction:2', label: 'Apfel', dueDate: null })]
  )
  assert.deepEqual(
    merged.map((row) => row.id),
    ['transaction:2', 'invoice:2']
  )
})

// ─── resolveYearEndStatus ────────────────────────────────────────

test('resolveYearEndStatus: a report with finalisedAt is finalized, regardless of the snapshot', () => {
  assert.equal(
    resolveYearEndStatus({ snapshotFinalizedAt: null, reportFinalisedAt: '2027-01-05T00:00:00Z' }),
    'finalized'
  )
  assert.equal(
    resolveYearEndStatus({
      snapshotFinalizedAt: '2027-01-01T00:00:00Z',
      reportFinalisedAt: '2027-01-05T00:00:00Z'
    }),
    'finalized'
  )
})

test('resolveYearEndStatus: a finalized snapshot with no report payload is legacy', () => {
  assert.equal(
    resolveYearEndStatus({ snapshotFinalizedAt: '2024-01-10T00:00:00Z', reportFinalisedAt: null }),
    'legacy'
  )
})

test('resolveYearEndStatus: neither set is open', () => {
  assert.equal(resolveYearEndStatus({ snapshotFinalizedAt: null, reportFinalisedAt: null }), 'open')
})

// ─── groupYearEndRows ────────────────────────────────────────────

const line = (id: string, amountCents = 100): YearEndReportLine => ({ id, label: id, amountCents })

test('groupYearEndRows: sorts known rows into their sections, preserving canonical order', () => {
  const rows = [
    line('gewinn'),
    line('umsatz'),
    line('net-worth'),
    line('private-net'),
    line('geschaeftsausgaben-brutto')
  ]
  const grouped = groupYearEndRows(rows)
  assert.deepEqual(
    grouped.tax.map((r) => r.id),
    ['umsatz', 'geschaeftsausgaben-brutto', 'gewinn']
  )
  assert.deepEqual(
    grouped.private.map((r) => r.id),
    ['private-net']
  )
  assert.deepEqual(
    grouped.networth.map((r) => r.id),
    ['net-worth']
  )
  assert.deepEqual(grouped.other, [])
})

test('groupYearEndRows: an unrecognised row id lands in "other" instead of being dropped', () => {
  const rows = [line('umsatz'), line('something-new')]
  const grouped = groupYearEndRows(rows)
  assert.deepEqual(
    grouped.other.map((r) => r.id),
    ['something-new']
  )
})

test('groupYearEndRows: missing rows for a section simply produce an empty array', () => {
  const grouped = groupYearEndRows([line('umsatz')])
  assert.deepEqual(grouped.private, [])
  assert.deepEqual(grouped.networth, [])
})

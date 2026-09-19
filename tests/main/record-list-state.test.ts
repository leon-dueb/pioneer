import assert from 'node:assert/strict'
import { test } from './cases'
import { resolveRecordListState } from '../../src/renderer/src/components/ui/recordListState'

const base = { loading: false, error: null, empty: false, filteredEmpty: false }

test('RecordList state: loading wins over everything else', () => {
  assert.equal(
    resolveRecordListState({
      ...base,
      loading: true,
      error: 'x',
      empty: true,
      filteredEmpty: true
    }),
    'loading'
  )
})

test('RecordList state: error wins over empty/filtered-empty when not loading', () => {
  assert.equal(
    resolveRecordListState({
      ...base,
      error: 'Laden fehlgeschlagen',
      empty: true,
      filteredEmpty: true
    }),
    'error'
  )
})

test('RecordList state: empty wins over filtered-empty when both are set (no records to filter)', () => {
  assert.equal(resolveRecordListState({ ...base, empty: true, filteredEmpty: true }), 'empty')
})

test('RecordList state: filtered-empty when there are records but the filter matches none', () => {
  assert.equal(
    resolveRecordListState({ ...base, empty: false, filteredEmpty: true }),
    'filtered-empty'
  )
})

test('RecordList state: content when none of the special states apply', () => {
  assert.equal(resolveRecordListState(base), 'content')
})

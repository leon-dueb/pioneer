import assert from 'node:assert/strict'
import { nextTick, ref } from 'vue'
import { test } from './cases'
import {
  activeFilterChips,
  amountMatches,
  inPeriod,
  listStorageKey,
  loadListState,
  matchesSearch,
  mergeListState,
  monthLabel,
  nextSort,
  normaliseAmountQuery,
  saveListState,
  sortRows,
  statusCounts,
  statusOptions,
  toCents,
  type ListState
} from '../../src/renderer/src/lib/list-state'
import { useListState } from '../../src/renderer/src/composables/useListState'

const defaults: ListState = {
  search: '',
  status: 'all',
  period: 'year',
  filters: { customer: null },
  sort: { key: 'date', dir: 'desc' }
}

type MemoryStorage = Pick<Storage, 'getItem' | 'setItem'>

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value)
  }
}

test('list state: amount queries accept Swiss and German notation', () => {
  assert.equal(normaliseAmountQuery('2480'), '2480')
  assert.equal(normaliseAmountQuery("2'480"), '2480')
  assert.equal(normaliseAmountQuery('2’480.00'), '2480.00')
  assert.equal(normaliseAmountQuery('2480,5'), '2480.5')
  assert.equal(normaliseAmountQuery('CHF 2480.'), '2480')
  assert.equal(normaliseAmountQuery('−1’250'), '1250')
  assert.equal(normaliseAmountQuery('Bergbeck'), null)
  assert.equal(normaliseAmountQuery('2026-041'), null)
})

test('list state: amount search matches by prefix of the Swiss figure', () => {
  assert.ok(amountMatches(248000, '2480'))
  assert.ok(amountMatches(248000, "2'480"))
  assert.ok(amountMatches(248000, '2’480.00'))
  assert.ok(amountMatches(248050, '2480,5'))
  assert.ok(!amountMatches(248000, '2480,5'))
  assert.ok(!amountMatches(248000, '480'))
  assert.ok(amountMatches(-125000, '1250'))
})

test('list state: matchesSearch looks in text fields and the amount', () => {
  const row = { number: '2026-041', customer: 'Bergbeck GmbH', notes: null }
  assert.ok(matchesSearch(row, '', ['number']))
  assert.ok(matchesSearch(row, 'bergbeck', ['customer']))
  assert.ok(matchesSearch(row, '041', ['number', (r) => r.customer]))
  assert.ok(!matchesSearch(row, 'säntis', ['number', 'customer', 'notes']))
  assert.ok(matchesSearch(row, '2’480', ['customer'], 248000))
  assert.ok(!matchesSearch(row, '2480', ['customer']))
})

test('list state: inPeriod handles the year, quarters and months', () => {
  assert.ok(inPeriod('2026-10-09', 'year'))
  assert.ok(inPeriod(null, 'year'))
  assert.ok(inPeriod('2026-10-09', 'q4'))
  assert.ok(!inPeriod('2026-09-30', 'q4'))
  assert.ok(inPeriod('2026-09-30', 'q3'))
  assert.ok(inPeriod('2026-01-01', 'q1'))
  assert.ok(inPeriod('2026-10-09', '10'))
  assert.ok(!inPeriod('2026-11-01', '10'))
  assert.ok(!inPeriod(null, 'q1'))
})

test('list state: monthLabel and toCents', () => {
  assert.equal(monthLabel('2026-10-06'), 'Oktober 2026')
  assert.equal(monthLabel('2026-03-01'), 'März 2026')
  assert.equal(monthLabel(null), '')
  assert.equal(toCents(2480.5), 248050)
  assert.equal(toCents(0.1 + 0.2), 30)
  assert.equal(toCents(null), 0)
})

test('list state: text sorts ascending first, amounts and dates descending first', () => {
  assert.deepEqual(nextSort(null, 'customer'), { key: 'customer', dir: 'asc' })
  assert.deepEqual(nextSort(null, 'amount', 'amount'), { key: 'amount', dir: 'desc' })
  assert.deepEqual(nextSort({ key: 'customer', dir: 'asc' }, 'date', 'date'), {
    key: 'date',
    dir: 'desc'
  })
  assert.deepEqual(nextSort({ key: 'amount', dir: 'desc' }, 'amount', 'amount'), {
    key: 'amount',
    dir: 'asc'
  })
})

test('list state: sortRows is stable, puts empties last and compares text the Swiss way', () => {
  const rows = [
    { id: 1, name: 'Zürich', amount: 5 },
    { id: 2, name: 'Atelier', amount: null },
    { id: 3, name: 'äpfel', amount: 20 },
    { id: 4, name: 'Bern', amount: 5 }
  ]
  const accessors = {
    name: (r: (typeof rows)[number]) => r.name,
    amount: (r: (typeof rows)[number]) => r.amount
  }
  assert.deepEqual(
    sortRows(rows, { key: 'name', dir: 'asc' }, accessors).map((r) => r.id),
    [3, 2, 4, 1]
  )
  assert.deepEqual(
    sortRows(rows, { key: 'amount', dir: 'desc' }, accessors).map((r) => r.id),
    [3, 1, 4, 2]
  )
  assert.deepEqual(
    sortRows(rows, { key: 'amount', dir: 'asc' }, accessors).map((r) => r.id),
    [1, 4, 3, 2]
  )
  assert.deepEqual(
    sortRows(rows, { key: 'missing', dir: 'asc' }, accessors).map((r) => r.id),
    [1, 2, 3, 4]
  )
})

test('list state: statusCounts and statusOptions put "Alle" first', () => {
  const counts = statusCounts([{ s: 'paid' }, { s: 'open' }, { s: 'paid' }], (r) => r.s)
  assert.deepEqual(counts, { all: 3, paid: 2, open: 1 })
  assert.deepEqual(statusOptions({ open: 'Offen', overdue: 'Überfällig' }, counts), [
    { value: 'all', label: 'Alle', count: 3 },
    { value: 'open', label: 'Offen', count: 1 },
    { value: 'overdue', label: 'Überfällig', count: 0 }
  ])
})

test('list state: chips name every filter that differs from the defaults', () => {
  const state: ListState = {
    ...defaults,
    search: ' rigi ',
    status: 'overdue',
    period: 'q3',
    filters: { customer: 7 }
  }
  const chips = activeFilterChips(state, defaults, {
    status: { overdue: 'Überfällig' },
    filters: { customer: { name: 'Kunde', value: (id) => (id === 7 ? 'Atelier Rigi' : '') } }
  })
  assert.deepEqual(chips, [
    { key: 'search', name: 'Suche', value: '„rigi“' },
    { key: 'status', name: 'Status', value: 'Überfällig' },
    { key: 'period', name: 'Zeitraum', value: 'Q3' },
    { key: 'customer', name: 'Kunde', value: 'Atelier Rigi' }
  ])
  assert.deepEqual(activeFilterChips(defaults, defaults), [])
  assert.deepEqual(
    activeFilterChips({ ...defaults, status: 'private' }, defaults, {
      status: { private: 'Privat' },
      statusName: 'Art'
    }),
    [{ key: 'status', name: 'Art', value: 'Privat' }]
  )
})

test('list state: stored state merges over the defaults and ignores corrupt values', () => {
  assert.deepEqual(mergeListState(null, defaults), defaults)
  assert.deepEqual(mergeListState('nonsense', defaults), defaults)
  const merged = mergeListState(
    {
      search: 'x',
      status: 42,
      period: 'q9',
      filters: { customer: 3, removed: 'y' },
      sort: { key: 'amount', dir: 'sideways' }
    },
    defaults
  )
  assert.deepEqual(merged, { ...defaults, search: 'x', filters: { customer: 3 } })

  const storage = memoryStorage({ [listStorageKey('broken')]: '{not json' })
  assert.deepEqual(loadListState(storage, 'broken', defaults), defaults)
  assert.deepEqual(loadListState(undefined, 'none', defaults), defaults)
  const throwing = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('full')
    }
  }
  assert.deepEqual(loadListState(throwing, 'x', defaults), defaults)
  saveListState(throwing, 'x', defaults)
})

test('list state: a stored status the list no longer knows falls back to the default', () => {
  const statuses = ['open', 'paid']
  assert.equal(mergeListState({ status: 'paid' }, defaults, statuses).status, 'paid')
  assert.equal(mergeListState({ status: 'all' }, defaults, statuses).status, 'all')
  assert.equal(mergeListState({ status: 'draft' }, defaults, statuses).status, 'all')
  const openFirst = { ...defaults, status: 'open' }
  assert.equal(mergeListState({ status: 'gone' }, openFirst, statuses).status, 'open')
  // Without the list's statuses there is nothing to check against.
  assert.equal(mergeListState({ status: 'draft' }, defaults).status, 'draft')

  const storage = memoryStorage({ [listStorageKey('old')]: JSON.stringify({ status: 'draft' }) })
  assert.equal(loadListState(storage, 'old', defaults, statuses).status, 'all')

  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage({ [listStorageKey('renamed')]: JSON.stringify({ status: 'draft' }) }),
    configurable: true
  })
  try {
    const list = useListState(
      'renamed',
      { sort: { key: 'date', dir: 'desc' } },
      { status: { open: 'Offen', paid: 'Bezahlt' } }
    )
    assert.equal(list.state.status, 'all')
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete (globalThis as { localStorage?: unknown }).localStorage
  }
})

test('useListState: filters, counts, sorts, totals and remembers per list', async () => {
  const storage = memoryStorage()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
  try {
    type Row = {
      id: number
      customer: string
      date: string
      status: string
      chf: number
      customerId: number
    }
    const source = ref<Row[]>([
      { id: 1, customer: 'Bergbeck', date: '2026-10-09', status: 'open', chf: 2480, customerId: 1 },
      {
        id: 2,
        customer: 'Atelier Rigi',
        date: '2026-10-02',
        status: 'paid',
        chf: 12526.84,
        customerId: 2
      },
      {
        id: 3,
        customer: 'Café Säntis',
        date: '2026-09-24',
        status: 'overdue',
        chf: 640,
        customerId: 3
      },
      { id: 4, customer: 'Bergbeck', date: '2026-07-31', status: 'paid', chf: 1890, customerId: 1 }
    ])
    const list = useListState(
      'invoices',
      { sort: { key: 'date', dir: 'desc' }, filters: { customer: null } },
      {
        status: { open: 'Offen', paid: 'Bezahlt', overdue: 'Überfällig' },
        filters: { customer: { name: 'Kunde', value: (id) => `Kunde ${id}` } }
      }
    )
    const result = list.apply(source, {
      search: ['customer'],
      amount: (row) => toCents(row.chf),
      date: (row) => row.date,
      status: (row) => row.status,
      filters: { customer: (row, id) => row.customerId === id },
      sort: {
        date: (row) => row.date,
        amount: (row) => toCents(row.chf),
        customer: (row) => row.customer
      }
    })

    assert.deepEqual(
      result.value.visible.map((r) => r.id),
      [1, 2, 3, 4]
    )
    assert.equal(result.value.total, 4)
    assert.equal(result.value.totalCents, 248000 + 1252684 + 64000 + 189000)

    list.state.period = 'q4'
    assert.deepEqual(
      result.value.visible.map((r) => r.id),
      [1, 2]
    )
    list.state.status = 'paid'
    assert.deepEqual(
      result.value.visible.map((r) => r.id),
      [2]
    )
    assert.deepEqual(result.value.counts, { all: 2, open: 1, paid: 1 })
    assert.equal(list.activeChips.length, 2)

    list.activeChips.find((chip) => chip.key === 'period')?.remove()
    assert.equal(list.state.period, 'year')
    assert.deepEqual(
      result.value.visible.map((r) => r.id),
      [2, 4]
    )

    list.state.status = 'all'
    list.setFilter('customer', 1)
    list.state.sort = { key: 'amount', dir: 'asc' }
    assert.deepEqual(
      result.value.visible.map((r) => r.id),
      [4, 1]
    )
    assert.deepEqual(
      list.activeChips.map((chip) => `${chip.name}: ${chip.value}`),
      ['Kunde: Kunde 1']
    )

    list.state.search = "2'480"
    assert.deepEqual(
      result.value.visible.map((r) => r.id),
      [1]
    )

    await nextTick()
    const saved = JSON.parse(storage.getItem(listStorageKey('invoices')) ?? '{}')
    assert.equal(saved.search, "2'480")
    assert.deepEqual(saved.filters, { customer: 1 })

    const again = useListState('invoices', {
      sort: { key: 'date', dir: 'desc' },
      filters: { customer: null }
    })
    assert.equal(again.state.search, "2'480")
    assert.deepEqual(again.state.sort, { key: 'amount', dir: 'asc' })

    list.reset()
    assert.equal(list.state.search, '')
    assert.equal(list.state.filters.customer, null)
    assert.deepEqual(list.state.sort, { key: 'amount', dir: 'asc' })
    assert.equal(list.activeChips.length, 0)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete (globalThis as { localStorage?: unknown }).localStorage
  }
})

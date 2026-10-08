// Pure filter, search and sort logic shared by every list view (LedgerTable + ListToolbar).
// Kept free of Vue and `window` so it runs in the Node test harness; composables/useListState.ts
// wraps it with reactivity and per-list persistence.

export type Period =
  | 'year'
  | 'q1'
  | 'q2'
  | 'q3'
  | 'q4'
  | '01'
  | '02'
  | '03'
  | '04'
  | '05'
  | '06'
  | '07'
  | '08'
  | '09'
  | '10'
  | '11'
  | '12'

export type SortDir = 'asc' | 'desc'

export interface SortState {
  key: string
  dir: SortDir
}

/** A column's data kind: decides the first sort direction (and LedgerTable's formatting). */
export type ValueKind = 'text' | 'amount' | 'date'

/** An extra filter's value; null means "not filtering". */
export type FilterValue = string | number | null

export interface ListState {
  search: string
  /** A status value, or 'all'. */
  status: string
  period: Period
  /** Extra filters by name, e.g. { customer: 12 }. */
  filters: Record<string, FilterValue>
  sort: SortState
}

export const MONTH_NAMES = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
]

export const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'year', label: 'Ganzes Jahr' },
  { value: 'q1', label: 'Q1' },
  { value: 'q2', label: 'Q2' },
  { value: 'q3', label: 'Q3' },
  { value: 'q4', label: 'Q4' },
  ...MONTH_NAMES.map((label, index) => ({
    value: String(index + 1).padStart(2, '0') as Period,
    label
  }))
]

const PERIODS = new Set<string>(PERIOD_OPTIONS.map((option) => option.value))

export function isPeriod(value: unknown): value is Period {
  return typeof value === 'string' && PERIODS.has(value)
}

export function periodLabel(period: Period): string {
  return PERIOD_OPTIONS.find((option) => option.value === period)?.label ?? period
}

/** The empty result under a filtered list. */
export const NO_RESULTS_TEXT = 'Nichts gefunden. Vielleicht ein Filter zu viel?'

/** CHF (as stored on records) to integer cents, so totals don't drift. */
export function toCents(chf: number | null | undefined): number {
  return chf == null || !Number.isFinite(chf) ? 0 : Math.round(chf * 100)
}

/** "Oktober 2026" for an ISO date; '' when there is none. */
export function monthLabel(isoDate: string | null | undefined): string {
  if (!isoDate || !/^\d{4}-\d{2}/.test(isoDate)) return ''
  const month = Number(isoDate.slice(5, 7))
  return `${MONTH_NAMES[month - 1] ?? ''} ${isoDate.slice(0, 4)}`.trim()
}

/** Whether an ISO date falls in the period. The year itself is the active year's job. */
export function inPeriod(isoDate: string | null | undefined, period: Period): boolean {
  if (period === 'year') return true
  if (!isoDate || !/^\d{4}-\d{2}/.test(isoDate)) return false
  const month = isoDate.slice(5, 7)
  if (period.startsWith('q')) {
    const quarter = Number(period.slice(1))
    return Math.ceil(Number(month) / 3) === quarter
  }
  return month === period
}

/**
 * The query as an amount, written the way people type Swiss and German figures: "2480",
 * "2'480", "2’480.00", "2480,5", "CHF 2480". Returns the normalised digits ("2480", "2480.5")
 * for prefix matching, or null when the query isn't a number.
 */
export function normaliseAmountQuery(query: string): string | null {
  const compact = query
    .trim()
    .toLowerCase()
    .replace(/^chf\s*/, '')
    .replace(/[\s'’]/g, '')
    .replace(/^[-−]/, '')
    .replace(',', '.')
  return /^\d+(\.\d{0,2})?$/.test(compact) ? compact.replace(/\.$/, '') : null
}

/** "2480" finds 2’480.00 and 2’480.50; "2480.5" finds 2’480.50 but not 2’480.00. */
export function amountMatches(cents: number, query: string): boolean {
  const normalised = normaliseAmountQuery(query)
  if (normalised === null) return false
  return (Math.abs(cents) / 100).toFixed(2).startsWith(normalised)
}

/** A row field to search: a property name or an accessor. */
export type SearchField<T> = keyof T | ((row: T) => unknown)

function fieldValue<T>(row: T, field: SearchField<T>): unknown {
  return typeof field === 'function' ? field(row) : row[field]
}

/** Case-insensitive substring match over the fields, plus an amount match when cents are given. */
export function matchesSearch<T>(
  row: T,
  query: string,
  fields: SearchField<T>[],
  amountCents?: number | null
): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  const textHit = fields.some((field) => {
    const value = fieldValue(row, field)
    return value != null && String(value).toLowerCase().includes(needle)
  })
  if (textHit) return true
  return amountCents != null && amountMatches(amountCents, needle)
}

/** The direction a column sorts on its first click: text A–Z, amounts and dates newest/largest first. */
export function firstSortDir(kind: ValueKind = 'text'): SortDir {
  return kind === 'text' ? 'asc' : 'desc'
}

/** A header click: the same column reverses, a new one starts in its first direction. */
export function nextSort(
  current: SortState | null | undefined,
  key: string,
  kind?: ValueKind
): SortState {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
  return { key, dir: firstSortDir(kind) }
}

export type SortValue = string | number | null | undefined

const collator = new Intl.Collator('de-CH', { numeric: true, sensitivity: 'base' })

function compareValues(a: SortValue, b: SortValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return collator.compare(String(a), String(b))
}

/**
 * A sorted copy. Empty values go last in both directions; ties keep their input order. A sort key
 * without an accessor returns the rows unchanged.
 */
export function sortRows<T>(
  rows: readonly T[],
  sort: SortState | null | undefined,
  accessors: Record<string, (row: T) => SortValue>
): T[] {
  const accessor = sort ? accessors[sort.key] : undefined
  if (!sort || !accessor) return [...rows]
  const factor = sort.dir === 'asc' ? 1 : -1
  return rows
    .map((row, index) => ({ row, index, value: accessor(row) }))
    .sort((a, b) => {
      const aEmpty = a.value == null || a.value === ''
      const bEmpty = b.value == null || b.value === ''
      if (aEmpty !== bEmpty) return aEmpty ? 1 : -1
      const order = aEmpty ? 0 : compareValues(a.value, b.value) * factor
      return order || a.index - b.index
    })
    .map((entry) => entry.row)
}

/** Rows per status, plus 'all'. */
export function statusCounts<T>(
  rows: readonly T[],
  statusOf: (row: T) => string
): Record<string, number> {
  const counts: Record<string, number> = { all: rows.length }
  for (const row of rows) {
    const status = statusOf(row)
    counts[status] = (counts[status] ?? 0) + 1
  }
  return counts
}

/** Segmented-control options: "Alle" first, then each status with its live count. */
export function statusOptions(
  labels: Record<string, string>,
  counts: Record<string, number>
): { value: string; label: string; count: number }[] {
  return [
    { value: 'all', label: 'Alle', count: counts.all ?? 0 },
    ...Object.entries(labels).map(([value, label]) => ({ value, label, count: counts[value] ?? 0 }))
  ]
}

/** How the chips name things: status labels, and per extra filter its name and value label. */
export interface ChipLabels {
  status?: Record<string, string>
  /** The status chip's name when the segmented control filters something else, e.g. "Art". */
  statusName?: string
  filters?: Record<string, { name: string; value: (value: string | number) => string }>
}

export interface FilterChip {
  /** 'search', 'status', 'period' or the extra filter's name. */
  key: string
  name: string
  value: string
}

/** The filters that differ from the defaults, as chips. Search shows whenever it's non-empty. */
export function activeFilterChips(
  state: ListState,
  defaults: ListState,
  labels: ChipLabels = {}
): FilterChip[] {
  const chips: FilterChip[] = []
  const query = state.search.trim()
  if (query) chips.push({ key: 'search', name: 'Suche', value: `„${query}“` })
  if (state.status !== defaults.status) {
    const value = state.status === 'all' ? 'Alle' : (labels.status?.[state.status] ?? state.status)
    chips.push({ key: 'status', name: labels.statusName ?? 'Status', value })
  }
  if (state.period !== defaults.period) {
    chips.push({ key: 'period', name: 'Zeitraum', value: periodLabel(state.period) })
  }
  for (const [key, value] of Object.entries(state.filters)) {
    if (value == null || value === '' || value === defaults.filters[key]) continue
    const label = labels.filters?.[key]
    chips.push({ key, name: label?.name ?? key, value: label ? label.value(value) : String(value) })
  }
  return chips
}

/** A fresh copy of the defaults, so resetting never shares nested objects. */
export function cloneState(state: ListState): ListState {
  return { ...state, filters: { ...state.filters }, sort: { ...state.sort } }
}

function isFilterValue(value: unknown): value is FilterValue {
  return value === null || typeof value === 'string' || typeof value === 'number'
}

/**
 * Stored state merged over the defaults: each field is taken only when it has the right shape, so
 * a corrupt or outdated entry falls back field by field instead of breaking the list. Extra
 * filters the list no longer has are dropped. With `statuses` (the list's status values), a
 * stored status the list no longer knows falls back too, since it would hide every row.
 */
export function mergeListState(
  stored: unknown,
  defaults: ListState,
  statuses?: readonly string[]
): ListState {
  const state = cloneState(defaults)
  if (!stored || typeof stored !== 'object') return state
  const raw = stored as Partial<Record<keyof ListState, unknown>>
  if (typeof raw.search === 'string') state.search = raw.search
  if (
    typeof raw.status === 'string' &&
    (!statuses || raw.status === 'all' || statuses.includes(raw.status))
  ) {
    state.status = raw.status
  }
  if (isPeriod(raw.period)) state.period = raw.period
  if (raw.filters && typeof raw.filters === 'object') {
    const filters = raw.filters as Record<string, unknown>
    for (const key of Object.keys(state.filters)) {
      if (isFilterValue(filters[key])) state.filters[key] = filters[key]
    }
  }
  const sort = raw.sort as Partial<SortState> | undefined
  if (
    sort &&
    typeof sort === 'object' &&
    typeof sort.key === 'string' &&
    (sort.dir === 'asc' || sort.dir === 'desc')
  ) {
    state.sort = { key: sort.key, dir: sort.dir }
  }
  return state
}

export function listStorageKey(listId: string): string {
  return `pioneer-list:${listId}`
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

/** Reads a list's remembered state; any storage or parse failure gives the defaults. `statuses`
 * as in mergeListState. */
export function loadListState(
  storage: StorageLike | undefined,
  listId: string,
  defaults: ListState,
  statuses?: readonly string[]
): ListState {
  try {
    const raw = storage?.getItem(listStorageKey(listId))
    return mergeListState(raw ? JSON.parse(raw) : null, defaults, statuses)
  } catch {
    return cloneState(defaults)
  }
}

/** Remembers a list's state; a full or blocked storage just means it isn't remembered. */
export function saveListState(
  storage: StorageLike | undefined,
  listId: string,
  state: ListState
): void {
  try {
    storage?.setItem(listStorageKey(listId), JSON.stringify(state))
  } catch {
    // Remembering filters is a convenience; never fail the list over it.
  }
}

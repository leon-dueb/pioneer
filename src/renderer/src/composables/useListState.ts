// Filter, search and sort state for one list view, remembered per list in localStorage.
// The logic lives in lib/list-state.ts; this adds reactivity, persistence and the chips.
import { computed, reactive, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import {
  activeFilterChips,
  cloneState,
  inPeriod,
  loadListState,
  matchesSearch,
  saveListState,
  sortRows,
  statusCounts,
  type ChipLabels,
  type FilterChip,
  type FilterValue,
  type ListState,
  type SearchField,
  type SortValue
} from '../lib/list-state'

/** Defaults for a list; omitted fields fall back to no search, all statuses, the whole year. */
export type ListDefaults = Partial<Omit<ListState, 'sort'>> & { sort: ListState['sort'] }

export interface ActiveChip extends FilterChip {
  /** Resets this one filter to its default. */
  remove: () => void
}

/** What a list knows about its rows, so apply() can filter, sort and total them. */
export interface ListApplyOptions<T> {
  /** Fields the search looks in. */
  search?: SearchField<T>[]
  /** The row's amount in cents: searched ("2480" finds 2’480.00) and summed into totalCents. */
  amount?: (row: T) => number | null | undefined
  /** The row's date (ISO) for the period filter; without it the period is ignored. */
  date?: (row: T) => string | null | undefined
  /** The row's status for the status filter and counts; without it the status is ignored. */
  status?: (row: T) => string
  /** Per extra filter: whether the row passes for the chosen (non-null) value. */
  filters?: Record<string, (row: T, value: string | number) => boolean>
  /** Sort accessors by column key; the sort state's key picks one. */
  sort?: Record<string, (row: T) => SortValue>
}

export interface ListResult<T> {
  /** The filtered, sorted rows to show. */
  visible: T[]
  /** All source rows (the "m" in "n von m"). */
  total: number
  /** Rows per status (and 'all') under every filter except the status itself. */
  counts: Record<string, number>
  /** Sum of `amount` over the visible rows, in cents. */
  totalCents: number
}

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

export interface ListStateApi {
  /** Reactive and writable: bind search, status, period, filters and sort straight to controls. */
  state: ListState
  /** Clears search and filters back to the defaults; keeps the sort. */
  reset: () => void
  setFilter: (key: string, value: FilterValue) => void
  /** Filters that differ from the defaults, for ListToolbar's chips. */
  readonly activeChips: ActiveChip[]
  apply: <T>(
    source: MaybeRefOrGetter<readonly T[]>,
    options: ListApplyOptions<T>
  ) => ComputedRef<ListResult<T>>
}

/**
 * @param listId Storage key, e.g. 'expenses'; one per list view.
 * @param labels Names for the chips (status labels, extra filter names and value labels).
 */
export function useListState(
  listId: string,
  defaults: ListDefaults,
  labels: MaybeRefOrGetter<ChipLabels> = {}
): ListStateApi {
  const base: ListState = {
    search: defaults.search ?? '',
    status: defaults.status ?? 'all',
    period: defaults.period ?? 'year',
    filters: { ...defaults.filters },
    sort: { ...defaults.sort }
  }

  const statusLabels = toValue(labels).status
  const statuses = statusLabels ? Object.keys(statusLabels) : undefined
  const state = reactive<ListState>(loadListState(storage(), listId, base, statuses))

  watch(state, (value) => saveListState(storage(), listId, value), { deep: true })

  function resetKey(key: string): void {
    if (key === 'search') state.search = base.search
    else if (key === 'status') state.status = base.status
    else if (key === 'period') state.period = base.period
    else if (key in state.filters) state.filters[key] = base.filters[key] ?? null
  }

  function reset(): void {
    const fresh = cloneState(base)
    state.search = fresh.search
    state.status = fresh.status
    state.period = fresh.period
    state.filters = fresh.filters
  }

  function setFilter(key: string, value: FilterValue): void {
    state.filters[key] = value
  }

  const activeChips = computed<ActiveChip[]>(() =>
    activeFilterChips(state, base, toValue(labels)).map((chip) => ({
      ...chip,
      remove: () => resetKey(chip.key)
    }))
  )

  /** Filters, then sorts the source; recomputes whenever the source or the state changes. */
  function apply<T>(
    source: MaybeRefOrGetter<readonly T[]>,
    options: ListApplyOptions<T>
  ): ComputedRef<ListResult<T>> {
    return computed(() => {
      const rows = toValue(source)
      const passesOthers = (row: T): boolean => {
        if (options.date && !inPeriod(options.date(row), state.period)) return false
        for (const [key, test] of Object.entries(options.filters ?? {})) {
          const value = state.filters[key]
          if (value != null && value !== '' && !test(row, value)) return false
        }
        if (state.search.trim()) {
          const cents = options.amount?.(row)
          if (!matchesSearch(row, state.search, options.search ?? [], cents)) return false
        }
        return true
      }

      const unstatused = rows.filter(passesOthers)
      const statusOf = options.status
      const counts = statusOf ? statusCounts(unstatused, statusOf) : { all: unstatused.length }
      const filtered =
        statusOf && state.status !== 'all'
          ? unstatused.filter((row) => statusOf(row) === state.status)
          : unstatused
      const visible = sortRows(filtered, state.sort, options.sort ?? {})
      const totalCents = options.amount
        ? visible.reduce((sum, row) => sum + (options.amount?.(row) ?? 0), 0)
        : 0
      return { visible, total: rows.length, counts, totalCents }
    })
  }

  // Reactive, so `list.activeChips` unwraps in templates as well as in scripts.
  return reactive({ state, reset, setFilter, activeChips, apply }) as ListStateApi
}

<script lang="ts">
import type { ValueKind } from '../../lib/list-state'

export interface LedgerColumn<T = Record<string, unknown>> {
  key: string
  /** Sentence case, e.g. "Betrag". */
  label: string
  /** Shown after the label in ink-3, e.g. "CHF", so cells stay bare numbers. */
  unit?: string
  /** 'amount' cells are cents, shown as 2’480.00; 'date' cells are ISO dates. Also sets the
   * first sort direction: text A–Z, amounts and dates descending. */
  kind?: ValueKind
  /** Defaults to 'end' for amounts, 'start' otherwise. */
  align?: 'start' | 'end'
  /** Any CSS width (e.g. '9rem', '12%'). Columns without one share the remaining width. */
  width?: string
  /** Clicking the header updates v-model:sort; needs the sort model bound. */
  sortable?: boolean
  /** Identifiers (invoice no., account code): mono, ink-2. */
  mono?: boolean
  /** The cell value; defaults to row[key]. A #cell-<key> slot overrides the rendering. */
  value?: (row: T) => unknown
}

export interface LedgerTotal {
  label: string
  /** What the total includes or leaves out, in ink-3 after the label. */
  note?: string
  /** In cents, unless formatTotal says otherwise. */
  cents: number
}
</script>

<script setup lang="ts" generic="T">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { PhArrowDown, PhArrowUp } from '@phosphor-icons/vue'
import { formatAmount, formatDate } from '../../lib/formatters'
import { monthLabel, nextSort, type SortState } from '../../lib/list-state'
import { droppingKey } from '../../composables/useTrashCount'

const props = withDefaults(
  defineProps<{
    columns: LedgerColumn<T>[]
    rows: readonly T[]
    /** A property holding a unique id, or a function returning one. */
    rowKey: keyof T | ((row: T) => string | number)
    /** Accessible name of the table, e.g. "Ausgaben". */
    label: string
    /** The row's ISO date: rows are grouped by month under a "Oktober 2026" row. Groups are
     * consecutive runs, so pass it only while the rows are sorted by that date. */
    groupBy?: (row: T) => string | null | undefined
    /** A group's subtotal in cents (or what formatTotal expects), shown in the amount column of
     * the month row. */
    groupTotal?: (rows: T[]) => number
    /** The footer total with the accounting double rule. */
    total?: LedgerTotal
    /** Formats the subtotals and the total; defaults to cents as 2’480.00. For a list totalling
     * something else, e.g. minutes as hours. */
    formatTotal?: (value: number) => string
    loading?: boolean
  }>(),
  {
    groupBy: undefined,
    groupTotal: undefined,
    total: undefined,
    formatTotal: (cents: number) => formatAmount(cents / 100),
    loading: false
  }
)

const sort = defineModel<SortState | null>('sort', { default: null })
const selectedKey = defineModel<string | number | null>('selectedKey', { default: null })

const emit = defineEmits<{
  /** Double-click or Enter: open the record's editor. */
  open: [row: T]
  /** Backspace or Delete on the selected row. */
  delete: [row: T]
}>()

defineSlots<
  {
    /** Shown in place of the rows when there are none (and not loading). */
    empty?: () => unknown
    /** Extra content in a month row after the count, e.g. a receipt tray. `month` is "2026-10"
     * ('' without a date), also on the row as data-group. */
    group?: (props: { month: string; label: string; rows: T[] }) => unknown
  } & {
    [K in `cell-${string}`]?: (props: { row: T }) => unknown
  } & {
    /** Replaces a header's label, e.g. with a select-all checkbox. */
    [K in `head-${string}`]?: (props: { column: LedgerColumn<T> }) => unknown
  }
>()

const id = useId()
const table = ref<HTMLTableElement | null>(null)

function keyOf(row: T): string | number {
  return typeof props.rowKey === 'function'
    ? props.rowKey(row)
    : (row[props.rowKey] as string | number)
}

function rowId(index: number): string {
  return `${id}-row-${index}`
}

function alignOf(column: LedgerColumn<T>): 'start' | 'end' {
  return column.align ?? (column.kind === 'amount' ? 'end' : 'start')
}

function rawValue(row: T, column: LedgerColumn<T>): unknown {
  return column.value ? column.value(row) : (row as Record<string, unknown>)[column.key]
}

function display(row: T, column: LedgerColumn<T>): string {
  const value = rawValue(row, column)
  if (value == null || value === '') return ''
  if (column.kind === 'amount') return formatAmount(Number(value) / 100)
  if (column.kind === 'date') return formatDate(String(value))
  return String(value)
}

function cellClass(column: LedgerColumn<T>): string[] {
  return [
    alignOf(column) === 'end' ? 'text-right' : 'text-left',
    column.kind === 'amount' || column.kind === 'date' ? 'tabular whitespace-nowrap' : 'truncate',
    column.kind === 'date' ? 'text-ink-2' : '',
    column.mono ? 'font-mono text-label text-ink-2' : ''
  ]
}

// Month subtotals and the total sit in the first amount column (the last column without one);
// the label spans the columns before it.
const amountIndex = computed(() => {
  const index = props.columns.findIndex((column) => column.kind === 'amount')
  return index === -1 ? props.columns.length - 1 : index
})
const labelSpan = computed(() => Math.max(amountIndex.value, 1))
const trailingSpan = computed(() => Math.max(props.columns.length - labelSpan.value - 1, 0))

type Line =
  | { type: 'group'; key: string; label: string; count: number; cents: number | null; rows: T[] }
  | { type: 'row'; key: string | number; row: T; index: number }

const lines = computed<Line[]>(() => {
  const result: Line[] = []
  let group: { line: Extract<Line, { type: 'group' }>; rows: T[] } | null = null
  const closeGroup = (): void => {
    if (group && props.groupTotal) group.line.cents = props.groupTotal(group.rows)
  }
  props.rows.forEach((row, index) => {
    if (props.groupBy) {
      const month = props.groupBy(row)?.slice(0, 7) ?? ''
      if (!group || group.line.key !== month) {
        closeGroup()
        const label = monthLabel(month ? `${month}-01` : null) || 'Ohne Datum'
        const rows: T[] = []
        group = { line: { type: 'group', key: month, label, count: 0, cents: null, rows }, rows }
        result.push(group.line)
      }
      group.line.count += 1
      group.rows.push(row)
    }
    result.push({ type: 'row', key: keyOf(row), row, index })
  })
  closeGroup()
  return result
})

// Fixed layout keeps columns steady while filtering; the minimum width keeps columns without a
// width from collapsing to nothing in a narrow window (the box scrolls sideways instead).
const minWidth = computed(() => {
  const fixed = props.columns.flatMap((column) => (column.width ? [column.width] : []))
  const flexible = props.columns.length - fixed.length
  return `calc(${[...fixed, `${flexible} * 8rem`].join(' + ')})`
})

const selectedIndex = computed(() =>
  selectedKey.value == null ? -1 : props.rows.findIndex((row) => keyOf(row) === selectedKey.value)
)

function headerClick(column: LedgerColumn<T>): void {
  sort.value = nextSort(sort.value, column.key, column.kind)
}

function ariaSort(column: LedgerColumn<T>): 'ascending' | 'descending' | undefined {
  if (!column.sortable || sort.value?.key !== column.key) return undefined
  return sort.value.dir === 'asc' ? 'ascending' : 'descending'
}

function select(index: number): void {
  const row = props.rows[index]
  if (row !== undefined) selectedKey.value = keyOf(row)
}

function onKeydown(event: KeyboardEvent): void {
  // Only when the table itself has focus: header buttons and anything inside cells keep their keys.
  if (event.target !== table.value || event.metaKey || event.ctrlKey || event.altKey) return
  const count = props.rows.length
  if (count === 0) return
  const current = selectedIndex.value
  const selected = current === -1 ? undefined : props.rows[current]
  switch (event.key) {
    case 'ArrowDown':
      select(current === -1 ? 0 : Math.min(current + 1, count - 1))
      break
    case 'ArrowUp':
      select(current === -1 ? count - 1 : Math.max(current - 1, 0))
      break
    case 'Home':
      select(0)
      break
    case 'End':
      select(count - 1)
      break
    // A held key repeats; it must not open or delete record after record.
    case 'Enter':
      if (!selected || event.repeat) return
      emit('open', selected)
      break
    case 'Backspace':
    case 'Delete':
      // A row already on its way to the bin is deleted once.
      if (!selected || event.repeat || keyOf(selected) === droppingKey.value) return
      emit('delete', selected)
      break
    default:
      return
  }
  event.preventDefault()
}

// Keep the selected row in view, whether the keyboard or the view moved it.
watch(selectedIndex, async (index) => {
  if (index === -1) return
  await nextTick()
  document.getElementById(rowId(index))?.scrollIntoView({ block: 'nearest' })
})
</script>

<template>
  <div class="group/ledger relative flex min-h-0 flex-1 flex-col">
    <div class="min-h-0 flex-1 overflow-auto">
      <table
        ref="table"
        role="grid"
        tabindex="0"
        :aria-label="label"
        :aria-busy="loading || undefined"
        :aria-activedescendant="selectedIndex === -1 ? undefined : rowId(selectedIndex)"
        class="w-full table-fixed border-separate border-spacing-0 text-small text-ink focus-visible:outline-none"
        :style="{ minWidth }"
        @keydown="onKeydown"
      >
        <colgroup>
          <col v-for="column in columns" :key="column.key" :style="{ width: column.width }" />
        </colgroup>
        <thead>
          <tr>
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :aria-sort="ariaSort(column)"
              class="sticky top-0 z-sticky h-row border-b border-line bg-surface px-3 text-label font-medium whitespace-nowrap first:pl-4 last:pr-4"
              :class="[
                alignOf(column) === 'end' ? 'text-right' : 'text-left',
                ariaSort(column) ? 'text-ink' : 'text-ink-3'
              ]"
            >
              <slot
                v-if="$slots[`head-${column.key}`]"
                :name="`head-${column.key}`"
                :column="column"
              />
              <button
                v-else-if="column.sortable"
                type="button"
                class="inline-flex max-w-full items-center gap-1 rounded-xs transition-colors duration-hover ease-out hover:text-ink-2"
                :class="[
                  alignOf(column) === 'end' && 'flex-row-reverse',
                  ariaSort(column) && 'hover:text-ink'
                ]"
                @click="headerClick(column)"
              >
                <span class="truncate">
                  {{ column.label
                  }}<span v-if="column.unit" class="ml-1 font-normal text-ink-3">{{
                    column.unit
                  }}</span>
                </span>
                <component
                  :is="sort?.dir === 'asc' ? PhArrowUp : PhArrowDown"
                  v-if="ariaSort(column)"
                  class="size-3 shrink-0 text-signal-text"
                  aria-hidden="true"
                />
              </button>
              <template v-else>
                {{ column.label
                }}<span v-if="column.unit" class="ml-1 font-normal text-ink-3">{{
                  column.unit
                }}</span>
              </template>
            </th>
          </tr>
        </thead>

        <tbody>
          <tr v-if="loading && rows.length === 0">
            <td :colspan="columns.length" class="h-row px-4 text-ink-3">Lädt…</td>
          </tr>
          <tr v-else-if="rows.length === 0">
            <td :colspan="columns.length" class="p-0">
              <slot name="empty">
                <p class="px-4 py-8 text-center text-ink-2">Keine Einträge.</p>
              </slot>
            </td>
          </tr>
          <template v-for="line in lines" :key="`${line.type}-${line.key}`">
            <tr v-if="line.type === 'group'" :data-group="line.key" class="scroll-mt-row">
              <td
                :colspan="labelSpan"
                class="h-control border-b border-line bg-canvas px-4 text-label font-medium text-ink-2"
              >
                {{ line.label }}
                <span class="ml-1.5 font-normal text-ink-3 tabular">{{ line.count }}</span>
                <slot name="group" :month="line.key" :label="line.label" :rows="line.rows" />
              </td>
              <td
                v-if="labelSpan < columns.length"
                class="h-control border-b border-line bg-canvas px-3 text-right text-label font-medium text-ink-2 tabular whitespace-nowrap last:pr-4"
              >
                <template v-if="line.cents !== null">{{ formatTotal(line.cents) }}</template>
              </td>
              <td
                v-if="trailingSpan > 0"
                :colspan="trailingSpan"
                class="h-control border-b border-line bg-canvas"
              />
            </tr>
            <tr
              v-else
              :id="rowId(line.index)"
              :aria-selected="line.key === selectedKey"
              class="scroll-mt-row scroll-mb-row cursor-default transition-colors duration-hover ease-out"
              :class="[
                line.key === selectedKey ? 'bg-pressed' : 'hover:bg-hover',
                line.key === droppingKey && 'dropping'
              ]"
              @click="selectedKey = line.key"
              @dblclick="emit('open', line.row)"
            >
              <td
                v-for="column in columns"
                :key="column.key"
                class="h-row border-b border-line-subtle px-3 first:pl-4 last:pr-4"
                :class="cellClass(column)"
              >
                <slot :name="`cell-${column.key}`" :row="line.row">{{
                  display(line.row, column)
                }}</slot>
              </td>
            </tr>
          </template>
        </tbody>

        <tfoot v-if="total && rows.length > 0">
          <tr>
            <td
              :colspan="labelSpan"
              class="sticky bottom-0 z-sticky h-row border-t border-line bg-surface px-4 text-body font-semibold"
            >
              {{ total.label }}
              <span v-if="total.note" class="ml-1 font-normal text-ink-3">{{ total.note }}</span>
            </td>
            <td
              v-if="labelSpan < columns.length"
              class="sticky bottom-0 z-sticky h-row border-t border-line bg-surface px-3 text-right text-body font-semibold tabular whitespace-nowrap last:pr-4"
            >
              <span class="border-b-4 border-double border-ink">{{
                formatTotal(total.cents)
              }}</span>
            </td>
            <td
              v-if="trailingSpan > 0"
              :colspan="trailingSpan"
              class="sticky bottom-0 z-sticky border-t border-line bg-surface"
            />
          </tr>
        </tfoot>
      </table>
    </div>
    <!-- The table's focus ring, drawn over the box: on the table itself the sticky rows hide it. -->
    <div
      class="pointer-events-none absolute inset-0 z-sticky hidden outline-2 -outline-offset-2 outline-focus-ring outline-solid group-has-[table:focus-visible]/ledger:block"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
/* A soft-deleted row drops toward the sidebar bin (down and left) and fades before it leaves. */
.dropping {
  translate: calc(-1 * var(--space-6)) var(--space-3);
  opacity: 0;
  /* It fades faster than it falls, so it never sits legibly over the row below. */
  transition:
    translate var(--duration-travel) var(--ease-travel),
    opacity var(--duration-reveal) var(--ease-out);
}
</style>

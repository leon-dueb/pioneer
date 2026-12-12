<script setup lang="ts">
// Search and filters above a LedgerTable: one row of controls, one row of active filters with
// the "n von m · Total" summary. State usually comes from composables/useListState.ts.
import { PhMagnifyingGlass, PhX } from '@phosphor-icons/vue'
import { computed } from 'vue'
import { formatAmount } from '../../lib/formatters'
import { PERIOD_OPTIONS, type FilterChip, type Period } from '../../lib/list-state'
import Button from './Button.vue'
import SegmentedControl from './SegmentedControl.vue'
import Select from './Select.vue'

const props = withDefaults(
  defineProps<{
    /** "Alle" first, each with its live count; see statusOptions() in lib/list-state. Leave
     * unset for a list without statuses. */
    statusOptions?: { value: string; label: string; count?: number }[]
    /** Accessible name of the status control when it filters something else, e.g. "Art". */
    statusLabel?: string
    /** Active filters as removable chips (useListState's activeChips). */
    chips?: (FilterChip & { remove: () => void })[]
    /** Visible rows, the "n" in "n von m". */
    shown: number
    /** All rows, the "m". */
    total: number
    /** Sum of the visible rows in cents; leave unset for lists without amounts. */
    totalCents?: number
    searchPlaceholder?: string
  }>(),
  {
    statusOptions: undefined,
    statusLabel: 'Status',
    chips: () => [],
    totalCents: undefined,
    searchPlaceholder: 'Suchen'
  }
)

const statusSelectOptions = computed(() =>
  props.statusOptions?.map((option) => ({
    value: option.value,
    label: option.count === undefined ? option.label : `${option.label} · ${option.count}`
  })) ?? []
)

const search = defineModel<string>('search', { required: true })
const status = defineModel<string>('status')
/** Leave unbound for a list without periods. */
const period = defineModel<Period>('period')

const emit = defineEmits<{
  /** "Alle Filter entfernen": reset search and filters (useListState's reset). */
  clear: []
}>()

defineSlots<{
  /** Extra selects after the period, e.g. Kunde. */
  filters?: () => unknown
}>()

function onSearchEscape(event: KeyboardEvent): void {
  // A first Esc clears the search; only an empty field lets Esc reach the page.
  if (!search.value) return
  event.stopPropagation()
  search.value = ''
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <div class="relative min-w-48 max-w-72 flex-1">
        <PhMagnifyingGlass
          class="pointer-events-none absolute top-1/2 left-2.5 size-icon-dense -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <input
          v-model="search"
          type="search"
          data-search
          :placeholder="searchPlaceholder"
          aria-label="Suchen"
          class="h-control w-full min-w-0 rounded-sm border border-line-control bg-surface pr-8 pl-8 text-body text-ink transition-colors duration-hover ease-out [&::-webkit-search-cancel-button]:hidden"
          @keydown.esc="onSearchEscape"
        />
        <button
          v-if="search"
          type="button"
          aria-label="Suche löschen"
          class="absolute top-1/2 right-1 flex size-control-sm -translate-y-1/2 items-center justify-center rounded-xs text-ink-3 transition-colors duration-hover ease-out hover:bg-hover hover:text-ink"
          @click="search = ''"
        >
          <PhX class="size-icon-dense" aria-hidden="true" />
        </button>
      </div>

      <SegmentedControl
        v-if="statusOptions && statusOptions.length <= 3 && status !== undefined"
        v-model="status"
        :options="statusOptions"
        :aria-label="statusLabel"
      />
      <div v-else-if="statusOptions && status !== undefined" class="w-44">
        <Select
          :model-value="status"
          :options="statusSelectOptions"
          :aria-label="statusLabel"
          @update:model-value="status = $event as string"
        />
      </div>

      <div v-if="period !== undefined" class="w-36">
        <Select
          :model-value="period"
          :options="PERIOD_OPTIONS"
          aria-label="Zeitraum"
          @update:model-value="period = $event as Period"
        />
      </div>

      <slot name="filters" />
    </div>

    <div class="flex min-h-control-sm flex-wrap items-center gap-1.5">
      <button
        v-for="chip in chips"
        :key="chip.key"
        type="button"
        :aria-label="`Filter ${chip.name} entfernen`"
        class="group inline-flex h-control-sm items-center gap-1.5 rounded-sm bg-signal-wash pr-1 pl-2.5 text-label text-ink"
        @click="chip.remove()"
      >
        <span class="font-medium text-ink-2">{{ chip.name }}</span>
        <span class="max-w-48 truncate">{{ chip.value }}</span>
        <span
          class="flex size-4.5 items-center justify-center rounded-xs text-ink-2 transition-colors duration-hover ease-out group-hover:bg-hover group-hover:text-ink"
          aria-hidden="true"
        >
          <PhX class="size-3" />
        </span>
      </button>
      <Button v-if="chips.length >= 2" variant="ghost" size="sm" @click="emit('clear')">
        Alle Filter entfernen
      </Button>

      <p class="ml-auto text-label text-ink-3 tabular" aria-live="polite">
        <span class="font-medium text-ink">{{ shown }}</span> von {{ total }}
        <template v-if="totalCents !== undefined">
          · Total CHF <span class="font-medium text-ink">{{ formatAmount(totalCents / 100) }}</span>
        </template>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
// Task 11 (Pioneer refinement): Papierkorb — lists soft-deleted records from
// Task 6's deletion_batches tracking (window.api.trash.list/restore) and
// offers a restore action.
//
// Two restore entry points exist on purpose:
//  1. The row's own "Wiederherstellen" button (`restoreRow` below) — the
//     durable path. It always works, independent of any toast.
//  2. A toast with the {label, run} action API (fired after a restore
//     succeeds is pointless, so instead this view uses the toast action for
//     "quick undo right after a delete" flows elsewhere — Trash.vue itself
//     doesn't delete anything, so it only ever exercises the row button).
// window.api.trash.restore can resolve to `{restored: false, reason}`
// *without throwing* (see RestoreResult in shared/contracts.ts) — e.g. a
// closed year, a missing linked customer, or a duplicate template name. The
// row must stay in the list and show that reason rather than silently
// vanishing or crashing, per the plan's "a failed restore leaves the row in
// trash, doesn't crash or silently vanish it."
import { computed, onMounted, ref } from 'vue'
import { PhArrowCounterClockwise, PhTrash } from '@phosphor-icons/vue'
import type { TrashItem, TrashKind } from '../../../shared/contracts'
import { useFeedback } from '../composables/useFeedback'
import PageShell from '../components/ui/PageShell.vue'
import RecordList from '../components/ui/RecordList.vue'
import Button from '../components/ui/Button.vue'
import Tag from '../components/ui/Tag.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import Icon from '../components/ui/Icon.vue'
import FilterSelect from '../components/ui/FilterSelect.vue'
import { formatDateTime } from '../lib/formatters'
import { refreshTrashCount } from '../composables/useTrashCount'

const { showSuccess, showError } = useFeedback()

const items = ref<TrashItem[]>([])
const loading = ref(false)
const loadError = ref<string | null>(null)
const restoringBatchId = ref<string | null>(null)
/** Per-row reason from the last failed restore attempt — kept visible until the next attempt or
 * a page reload, so the user sees exactly why a row won't come back instead of a vanishing toast. */
const failureReasons = ref<Record<string, string>>({})

const filterKind = ref<TrashKind | ''>('')

const KIND_LABELS: Record<TrashKind, string> = {
  invoice: 'Rechnung',
  transaction: 'Buchung',
  asset: 'Anlage',
  customer: 'Kunde',
  timeEntry: 'Zeiteintrag',
  template: 'Rechnungsvorlage'
}

const kindOptions: { value: TrashKind; label: string }[] = (
  Object.entries(KIND_LABELS) as [TrashKind, string][]
).map(([value, label]) => ({ value, label }))

const filteredItems = computed(() => {
  if (!filterKind.value) return items.value
  return items.value.filter((item) => item.kind === filterKind.value)
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    items.value = await window.api.trash.list()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  } finally {
    loading.value = false
  }
}

onMounted(load)

const resetFilters = (): void => {
  filterKind.value = ''
}

async function restoreRow(item: TrashItem): Promise<void> {
  if (restoringBatchId.value) return
  restoringBatchId.value = item.batchId
  delete failureReasons.value[item.batchId]
  try {
    const result = await window.api.trash.restore(item.batchId)
    if (result.restored) {
      void refreshTrashCount()
      showSuccess(`${item.label} wurde wiederhergestellt.`)
      items.value = items.value.filter((row) => row.batchId !== item.batchId)
    } else {
      // Genuinely not restored — leave the row exactly where it is, surface why.
      failureReasons.value = { ...failureReasons.value, [item.batchId]: result.reason }
      showError(result.reason)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    failureReasons.value = { ...failureReasons.value, [item.batchId]: message }
    showError(message)
  } finally {
    restoringBatchId.value = null
  }
}
</script>

<template>
  <PageShell
    title="Papierkorb"
    subtitle="Gelöschte Einträge — wiederherstellen oder endgültig im Verlauf lassen."
  >
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <FilterSelect v-model="filterKind" :active="!!filterKind" aria-label="Nach Typ filtern">
        <option value="">Alle Typen</option>
        <option v-for="opt in kindOptions" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </option>
      </FilterSelect>
    </div>

    <div class="rounded-md border border-line-subtle bg-surface" style="min-height: 320px">
      <RecordList
        :loading="loading"
        :error="loadError"
        :empty="!loading && !loadError && items.length === 0"
        :filtered-empty="!loading && !loadError && items.length > 0 && filteredItems.length === 0"
        @retry="load"
        @clear-filters="resetFilters"
      >
        <template #empty>
          <div class="flex flex-col items-center gap-2 py-16 text-center">
            <Icon :icon="PhTrash" :size="28" class="text-ink-3" />
            <p class="text-small font-medium text-ink">Papierkorb ist leer</p>
            <p class="text-label text-ink-3">
              Gelöschte Rechnungen, Buchungen, Anlagen, Kunden, Zeiteinträge und Vorlagen erscheinen
              hier.
            </p>
          </div>
        </template>

        <ul class="divide-y divide-line-subtle">
          <li
            v-for="item in filteredItems"
            :key="item.batchId"
            class="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <Tag>{{ KIND_LABELS[item.kind] }}</Tag>
                <StatusPill v-if="item.legacy" variant="caution">Alte Löschung</StatusPill>
                <span class="truncate text-small font-medium text-ink">{{ item.label }}</span>
              </div>
              <p class="mt-1 text-label text-ink-3">
                Gelöscht am {{ formatDateTime(item.deletedAt) }}
              </p>
              <p v-if="failureReasons[item.batchId]" class="mt-1 text-label text-negative">
                {{ failureReasons[item.batchId] }}
              </p>
            </div>

            <Button
              size="sm"
              class="shrink-0"
              :disabled="restoringBatchId === item.batchId"
              :loading="restoringBatchId === item.batchId"
              @click="restoreRow(item)"
            >
              <Icon :icon="PhArrowCounterClockwise" :size="15" aria-hidden="true" />
              Wiederherstellen
            </Button>
          </li>
        </ul>
      </RecordList>
    </div>
  </PageShell>
</template>

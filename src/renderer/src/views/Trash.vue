<script setup lang="ts">
// Papierkorb: every soft-deleted record, one row per deletion batch. Restoring brings the whole
// batch back (an invoice with its items, a purchase with its asset). A refused restore
// ({ restored: false, reason }) keeps the row and shows the reason in the inspector.
// Nothing is ever deleted for good here.
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { PhArrowCounterClockwise } from '@phosphor-icons/vue'
import type { TrashItem } from '../../../shared/contracts'
import { refreshTrashCount, trashCount } from '../composables/useTrashCount'
import { useListState } from '../composables/useListState'
import { useToast } from '../composables/useToast'
import { errorMessage } from '../lib/error-message'
import { formatAmount, formatDateTime } from '../lib/formatters'
import { toCents } from '../lib/list-state'
import { restoredRoute, trashArt } from '../lib/trash'
import type { Fact } from '../components/ui/Facts.vue'
import PageShell from '../components/ui/PageShell.vue'
import LedgerLayout from '../components/ui/LedgerLayout.vue'
import LedgerTable, { type LedgerColumn } from '../components/ui/LedgerTable.vue'
import ListToolbar from '../components/ui/ListToolbar.vue'
import NoResults from '../components/ui/NoResults.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import BinDrawing from '../components/ui/drawings/BinDrawing.vue'
import Inspector from '../components/ui/Inspector.vue'
import InspectorSection from '../components/ui/InspectorSection.vue'
import Facts from '../components/ui/Facts.vue'
import Button from '../components/ui/Button.vue'
import Select from '../components/ui/Select.vue'
import StatusPill from '../components/ui/StatusPill.vue'

const toast = useToast()
const router = useRouter()

const items = ref<TrashItem[]>([])
const loading = ref(false)
const loadError = ref<string | null>(null)
const restoring = ref<string | null>(null)
/** Why the last restore of a row was refused; stays until the next attempt. */
const failures = ref<Record<string, string>>({})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    items.value = await window.api.trash.list()
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

onMounted(load)
// An undo toast elsewhere can restore an item while this list is open.
watch(trashCount, () => void load())

const list = useListState(
  'trash',
  { status: 'all', filters: { art: null }, sort: { key: 'deleted', dir: 'desc' } },
  { filters: { art: { name: 'Art', value: (value) => String(value) } } }
)

const result = list.apply(items, {
  search: ['label', (row) => trashArt(row)],
  amount: (row) => (row.amount == null ? null : toCents(row.amount)),
  filters: { art: (row, value) => trashArt(row) === value },
  sort: {
    deleted: (row) => row.deletedAt,
    art: (row) => trashArt(row),
    label: (row) => row.label,
    amount: (row) => row.amount
  }
})

const artOptions = computed(() => [
  { value: '', label: 'Alle Arten' },
  ...[...new Set(items.value.map(trashArt))]
    .sort((a, b) => a.localeCompare(b, 'de-CH'))
    .map((art) => ({ value: art, label: art }))
])

const columns: LedgerColumn<TrashItem>[] = [
  {
    key: 'deleted',
    label: 'Gelöscht am',
    kind: 'date',
    width: '8rem',
    sortable: true,
    value: (row) => row.deletedAt
  },
  { key: 'art', label: 'Art', width: '9rem', sortable: true, value: (row) => trashArt(row) },
  { key: 'label', label: 'Bezeichnung', sortable: true },
  {
    key: 'amount',
    label: 'Betrag',
    unit: 'CHF',
    kind: 'amount',
    width: '8rem',
    sortable: true,
    value: (row) => (row.amount == null ? null : toCents(row.amount))
  }
]

const selectedKey = ref<string | null>(null)
const selected = computed(
  () => result.value.visible.find((row) => row.batchId === selectedKey.value) ?? null
)

watch(
  () => result.value.visible,
  (rows) => {
    if (selectedKey.value === null || !rows.some((row) => row.batchId === selectedKey.value)) {
      selectedKey.value = rows[0]?.batchId ?? null
    }
  }
)

const facts = computed<Fact[]>(() => {
  const item = selected.value
  if (!item) return []
  return [
    { label: 'Art', value: trashArt(item) },
    { label: 'Gelöscht am', value: formatDateTime(item.deletedAt), numeric: true },
    ...(item.amount == null
      ? []
      : [{ label: 'Betrag CHF', value: formatAmount(item.amount), numeric: true }])
  ]
})

async function restore(item: TrashItem): Promise<void> {
  if (restoring.value) return
  restoring.value = item.batchId
  const cleared = { ...failures.value }
  delete cleared[item.batchId]
  failures.value = cleared
  try {
    const outcome = await window.api.trash.restore(item.batchId)
    if (!outcome.restored) {
      failures.value = { ...failures.value, [item.batchId]: outcome.reason }
      toast.error(`${item.label} nicht wiederhergestellt: ${outcome.reason}`)
      return
    }
    void refreshTrashCount()
    const rows = result.value.visible
    const index = rows.findIndex((row) => row.batchId === item.batchId)
    selectedKey.value = (rows[index + 1] ?? rows[index - 1])?.batchId ?? null
    items.value = items.value.filter((row) => row.batchId !== item.batchId)

    const target = restoredRoute(item)
    const message = `${trashArt(item)} wiederhergestellt.`
    if (target) {
      toast.show('success', message, {
        label: 'Öffnen',
        run: async () => {
          await router.push(target)
        }
      })
    } else {
      toast.success(message)
    }
  } catch (error) {
    const reason = errorMessage(error)
    failures.value = { ...failures.value, [item.batchId]: reason }
    toast.error(`${item.label} nicht wiederhergestellt: ${reason}`)
  } finally {
    restoring.value = null
  }
}
</script>

<template>
  <PageShell title="Papierkorb" fill>
    <LedgerLayout>
      <template #toolbar>
        <ListToolbar
          v-model:search="list.state.search"
          :chips="list.activeChips"
          :shown="result.visible.length"
          :total="result.total"
          search-placeholder="Bezeichnung, Art oder Betrag"
          @clear="list.reset()"
        >
          <template #filters>
            <div class="w-44">
              <Select
                :model-value="list.state.filters.art ?? ''"
                :options="artOptions"
                aria-label="Art"
                @update:model-value="list.setFilter('art', $event ? String($event) : null)"
              />
            </div>
          </template>
        </ListToolbar>
      </template>

      <LedgerTable
        v-model:sort="list.state.sort"
        v-model:selected-key="selectedKey"
        :columns="columns"
        :rows="result.visible"
        row-key="batchId"
        label="Papierkorb"
        :loading="loading"
        @open="restore"
      >
        <template #cell-label="{ row }">
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate">{{ row.label }}</span>
            <span v-if="failures[row.batchId]" class="shrink-0 text-label text-negative">
              Nicht wiederhergestellt
            </span>
          </span>
        </template>
        <template #empty>
          <div v-if="loadError" class="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p class="text-body text-ink-2">
              Der Papierkorb liess sich nicht laden: {{ loadError }}
            </p>
            <Button size="sm" @click="load">Erneut laden</Button>
          </div>
          <EmptyState v-else-if="result.total === 0" title="Papierkorb leer. Sehr ordentlich.">
            <template #drawing><BinDrawing /></template>
          </EmptyState>
          <NoResults v-else @clear="list.reset()" />
        </template>
      </LedgerTable>

      <template #inspector>
        <Inspector v-if="selected" :title="selected.label" @close="selectedKey = null">
          <template #title>
            <span class="mr-2">{{ selected.label }}</span>
            <StatusPill v-if="selected.legacy" variant="caution" class="align-middle">
              Ältere Löschung
            </StatusPill>
          </template>
          <template #primary>
            <Button
              variant="signal"
              size="sm"
              :icon="PhArrowCounterClockwise"
              kbd="↵"
              :loading="restoring === selected.batchId"
              @click="restore(selected)"
            >
              Wiederherstellen
            </Button>
          </template>

          <InspectorSection v-if="failures[selected.batchId]">
            <p role="alert" class="text-small text-negative">
              {{ failures[selected.batchId] }}
            </p>
          </InspectorSection>
          <InspectorSection>
            <Facts :items="facts" />
          </InspectorSection>
          <InspectorSection>
            <p v-if="selected.legacy" class="text-small text-ink-2">
              Gelöscht, bevor Pioneer Löschungen gesammelt hat. Wiederhergestellt wird nur der
              Eintrag selbst, ohne verknüpfte Positionen oder Zeiteinträge.
            </p>
            <p v-else class="text-small text-ink-2">
              Wiederherstellen holt alles zurück, was mit diesem Eintrag gelöscht wurde, zum
              Beispiel die Positionen einer Rechnung oder die Anlage zu einer Investition.
            </p>
          </InspectorSection>
        </Inspector>
        <Inspector v-else-if="result.total > 0" empty />
      </template>
    </LedgerLayout>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PhPlus } from '@phosphor-icons/vue'
import type { AssetWithDepreciation } from '../../../shared/types'
import { useAssets } from '../composables/useAssets'
import { activeYear } from '../composables/useAppState'
import { useListState } from '../composables/useListState'
import { useSoftDelete } from '../composables/useSoftDelete'
import { useToast } from '../composables/useToast'
import { statusOptions, toCents } from '../lib/list-state'
import { ASSET_STATUS_LABELS, assetListStatus, yearEndBookValue } from '../lib/assets'
import { errorMessage } from '../lib/error-message'
import PageShell from '../components/ui/PageShell.vue'
import LedgerLayout from '../components/ui/LedgerLayout.vue'
import LedgerTable, { type LedgerColumn } from '../components/ui/LedgerTable.vue'
import ListToolbar from '../components/ui/ListToolbar.vue'
import NoResults from '../components/ui/NoResults.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import RangeDrawing from '../components/ui/drawings/RangeDrawing.vue'
import Inspector from '../components/ui/Inspector.vue'
import Button from '../components/ui/Button.vue'
import AssetInspector from '../components/assets/AssetInspector.vue'
import AssetSheet from '../components/assets/AssetSheet.vue'
import RetireAssetDialog from '../components/assets/RetireAssetDialog.vue'

type Row = AssetWithDepreciation

const { assets, loading, error: loadError, load } = useAssets()
const { softDelete } = useSoftDelete()
const toast = useToast()
const route = useRoute()
const router = useRouter()

// Book values are for the active year's end; switching the year recomputes them.
watch(activeYear, () => void load())

const list = useListState(
  'assets',
  { status: 'all', sort: { key: 'date', dir: 'desc' } },
  { status: ASSET_STATUS_LABELS }
)

const result = list.apply(assets, {
  search: ['name', 'description'],
  amount: (row) => toCents(row.purchase_price),
  status: assetListStatus,
  sort: {
    name: (row) => row.name,
    date: (row) => row.purchase_date,
    price: (row) => row.purchase_price,
    book: (row) => yearEndBookValue(row, activeYear.value),
    status: (row) => ASSET_STATUS_LABELS[assetListStatus(row)]
  }
})

const columns = computed<LedgerColumn<Row>[]>(() => [
  { key: 'name', label: 'Bezeichnung', sortable: true },
  {
    key: 'date',
    label: 'Angeschafft am',
    kind: 'date',
    width: '8.75rem',
    sortable: true,
    value: (row) => row.purchase_date
  },
  {
    key: 'price',
    label: 'Anschaffungswert',
    unit: 'CHF',
    kind: 'amount',
    width: '10.25rem',
    sortable: true,
    value: (row) => toCents(row.purchase_price)
  },
  {
    key: 'book',
    label: 'Buchwert',
    unit: 'CHF',
    kind: 'amount',
    width: '8rem',
    sortable: true,
    value: (row) => toCents(yearEndBookValue(row, activeYear.value))
  },
  { key: 'status', label: 'Status', width: '7.5rem', sortable: true }
])

const selectedKey = ref<number | null>(null)
const selected = computed(
  () => result.value.visible.find((row) => row.id === selectedKey.value) ?? null
)

// Arriving with ?select=<id> (e.g. from the Papierkorb) selects that asset once it's loaded;
// otherwise the first row is selected so the inspector has something to show.
watch(
  () => result.value.visible,
  (rows) => {
    const requested = Number(route.query.select)
    if (requested && rows.some((row) => row.id === requested)) {
      selectedKey.value = requested
      const query = { ...route.query }
      delete query.select
      void router.replace({ query })
      return
    }
    if (selectedKey.value === null || !rows.some((row) => row.id === selectedKey.value)) {
      selectedKey.value = rows[0]?.id ?? null
    }
  },
  { immediate: true }
)

const sheetOpen = ref(false)
const editing = ref<Row | null>(null)
const retireOpen = ref(false)

function create(): void {
  editing.value = null
  sheetOpen.value = true
}

function edit(row: Row): void {
  editing.value = row
  sheetOpen.value = true
}

async function onSaved(asset: { id: number }): Promise<void> {
  await load()
  selectedKey.value = asset.id
}

async function remove(row: Row): Promise<void> {
  const rows = result.value.visible
  const index = rows.findIndex((entry) => entry.id === row.id)
  const neighbour = rows[index + 1] ?? rows[index - 1] ?? null
  await softDelete({
    run: () => window.api.assets.softDelete(row.id),
    key: row.id,
    label: 'Anlage',
    onDone: async () => {
      selectedKey.value = neighbour?.id ?? null
      await load()
    },
    onRestored: async () => {
      await load()
      selectedKey.value = row.id
    }
  })
}

async function showFile(row: Row): Promise<void> {
  if (!row.file_path) return
  try {
    await window.api.assets.openFile(row.file_path)
  } catch (error) {
    toast.error(`Beleg nicht gefunden: ${errorMessage(error)}`)
  }
}
</script>

<template>
  <PageShell title="Anlagen" fill>
    <template #actions>
      <Button variant="signal" :icon="PhPlus" @click="create">Anlage erfassen</Button>
    </template>

    <LedgerLayout>
      <template #toolbar>
        <ListToolbar
          v-model:search="list.state.search"
          v-model:status="list.state.status"
          :status-options="statusOptions(ASSET_STATUS_LABELS, result.counts)"
          :chips="list.activeChips"
          :shown="result.visible.length"
          :total="result.total"
          search-placeholder="Bezeichnung, Notiz oder Betrag"
          @clear="list.reset()"
        />
      </template>

      <LedgerTable
        v-model:sort="list.state.sort"
        v-model:selected-key="selectedKey"
        :columns="columns"
        :rows="result.visible"
        row-key="id"
        label="Anlagen"
        :loading="loading"
        @open="edit"
        @delete="remove"
      >
        <template #cell-status="{ row }">
          <span :class="assetListStatus(row) === 'retired' ? 'text-ink-3' : 'text-ink-2'">
            {{ ASSET_STATUS_LABELS[assetListStatus(row)] }}
          </span>
        </template>
        <template #empty>
          <div v-if="loadError" class="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p class="text-body text-ink-2">
              Die Anlagen liessen sich nicht laden: {{ loadError }}
            </p>
            <Button size="sm" @click="load">Erneut laden</Button>
          </div>
          <EmptyState
            v-else-if="result.total === 0"
            title="Noch keine Anlagen"
            description="Was mehrere Jahre hält und mehr als CHF 1’000 kostet, wird hier über die Jahre abgeschrieben."
          >
            <template #drawing><RangeDrawing /></template>
          </EmptyState>
          <NoResults v-else @clear="list.reset()" />
        </template>
      </LedgerTable>

      <template #inspector>
        <AssetInspector
          v-if="selected"
          :asset="selected"
          :year="activeYear"
          @close="selectedKey = null"
          @edit="edit(selected)"
          @retire="retireOpen = true"
          @delete="remove(selected)"
          @show-file="showFile(selected)"
        />
        <Inspector v-else-if="result.total > 0" empty />
      </template>
    </LedgerLayout>

    <AssetSheet v-model:open="sheetOpen" :asset="editing" @saved="onSaved" />
    <RetireAssetDialog v-model:open="retireOpen" :asset="selected" @retired="load" />
  </PageShell>
</template>

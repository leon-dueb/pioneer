<script setup lang="ts">
import { computed, ref } from 'vue'
import { PhPlus, PhTag, PhEye, PhPencil, PhTrash, PhArrowSquareOut } from '@phosphor-icons/vue'
import { useAssets } from '../composables/useAssets'
import { useDialog } from '../composables/useDialog'
import type { Asset, AssetWithDepreciation } from '../../../shared/types'
import { formatCurrency, formatDate } from '../lib/formatters'
import Button from '../components/ui/Button.vue'
import IconButton from '../components/ui/IconButton.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import Input from '../components/ui/Input.vue'
import Select from '../components/ui/Select.vue'
import PageShell from '../components/ui/PageShell.vue'
import RecordList from '../components/ui/RecordList.vue'
import AssetDialog from '../components/assets/AssetDialog.vue'
import AssetDetailModal from '../components/assets/AssetDetailModal.vue'
import SellDialog from '../components/assets/SellDialog.vue'
import { refreshTrashCount } from '../composables/useTrashCount'

const { assets, loading, error: loadError, load } = useAssets()
const dialog = useDialog()

const searchQuery = ref('')
const filterStatus = ref<'all' | 'active' | 'sold' | 'disposed'>('all')
const filterYear = ref<number | string>('')

const isAssetDialogOpen = ref(false)
const editingAsset = ref<Asset | null>(null)
const isDetailModalOpen = ref(false)
const detailAsset = ref<AssetWithDepreciation | null>(null)
const isSellDialogOpen = ref(false)
const sellAsset = ref<Asset | null>(null)

const purchaseYears = computed(() => {
  const years = new Set<number>()
  for (const asset of assets.value) {
    const year = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
    if (!Number.isNaN(year)) years.add(year)
  }
  return Array.from(years).sort((a, b) => b - a)
})

const statusOptions = [
  { value: 'all', label: 'Alle Status' },
  { value: 'active', label: 'Aktiv' },
  { value: 'sold', label: 'Verkauft' },
  { value: 'disposed', label: 'Ausgesondert' }
]

const yearOptions = computed(() => [
  { value: '', label: 'Alle Jahre' },
  ...purchaseYears.value.map((year) => ({ value: year, label: String(year) }))
])

// Select emits the widened `string | number | null`; narrow it back to the
// refs' own types rather than loosening them and losing safety in the filters.
const setFilterStatus = (value: string | number | null) => {
  filterStatus.value = (value ?? 'all') as typeof filterStatus.value
}

const setFilterYear = (value: string | number | null) => {
  filterYear.value = value ?? ''
}

const filteredAssets = computed(() =>
  assets.value.filter((asset) => {
    if (filterStatus.value !== 'all' && asset.status !== filterStatus.value) return false
    if (filterYear.value) {
      const assetYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
      if (assetYear !== Number(filterYear.value)) return false
    }
    if (searchQuery.value) {
      const q = searchQuery.value.toLowerCase()
      if (!asset.name.toLowerCase().includes(q) && !asset.description?.toLowerCase().includes(q))
        return false
    }
    return true
  })
)

const statusPillVariant = (status: string) => {
  if (status === 'sold') return 'caution'
  if (status === 'disposed') return 'negative'
  return 'neutral'
}

const statusLabel = (status: string) => {
  const labels: Record<string, string> = {
    active: 'Aktiv',
    sold: 'Verkauft',
    disposed: 'Ausgesondert'
  }
  return labels[status] || status
}

const openCreateDialog = () => {
  editingAsset.value = null
  isAssetDialogOpen.value = true
}

const closeAssetDialog = () => {
  isAssetDialogOpen.value = false
  editingAsset.value = null
}

const handleSaveAsset = async () => {
  closeAssetDialog()
  await load()
}

const openDetailModal = (asset: AssetWithDepreciation) => {
  detailAsset.value = asset
  isDetailModalOpen.value = true
}

const closeDetailModal = () => {
  isDetailModalOpen.value = false
  detailAsset.value = null
}

const openSellDialog = (asset: Asset) => {
  sellAsset.value = asset
  isSellDialogOpen.value = true
}

const closeSellDialog = () => {
  isSellDialogOpen.value = false
  sellAsset.value = null
}

const handleSellAsset = async () => {
  closeSellDialog()
  closeDetailModal()
  await load()
}

const handleDeleteAsset = async (id: number) => {
  const shouldDelete = await dialog.confirm({
    title: 'Anlage löschen',
    message: 'Anlage wirklich löschen?',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!shouldDelete) return
  await window.api.assets.softDelete(id)
  void refreshTrashCount()
  closeDetailModal()
  await load()
}

const handleEditAsset = (asset: Asset) => {
  closeDetailModal()
  editingAsset.value = asset
  isAssetDialogOpen.value = true
}

const resetFilters = (): void => {
  searchQuery.value = ''
  filterStatus.value = 'all'
  filterYear.value = ''
}
</script>

<template>
  <PageShell
    title="Abschreibungen"
    subtitle="Langlebige Wirtschaftsgüter über CHF 1’000, die über mehrere Jahre abgeschrieben werden."
  >
    <template #actions>
      <Button variant="signal" @click="openCreateDialog">
        <PhPlus :size="16" aria-hidden="true" />
        Neue Anlage
      </Button>
    </template>

    <div class="flex h-full min-h-0 flex-col space-y-4">
      <!-- Filter bar -->
      <div class="flex flex-col sm:flex-row gap-3">
        <Input
          v-model="searchQuery"
          type="text"
          placeholder="Suche nach Name oder Beschreibung…"
          data-search
          class="flex-1"
        />
        <Select
          :model-value="filterStatus"
          :options="statusOptions"
          class="w-full sm:w-44"
          aria-label="Nach Status filtern"
          @update:model-value="setFilterStatus"
        />
        <Select
          :model-value="filterYear"
          :options="yearOptions"
          class="w-full sm:w-36"
          aria-label="Nach Jahr filtern"
          @update:model-value="setFilterYear"
        />
      </div>

      <!-- Table -->
      <div
        class="flex-1 min-h-0 flex flex-col bg-surface border border-line rounded-md overflow-hidden"
      >
        <RecordList
          :loading="loading"
          :error="loadError"
          :empty="!loading && !loadError && assets.length === 0"
          :filtered-empty="
            !loading && !loadError && assets.length > 0 && filteredAssets.length === 0
          "
          @retry="load"
          @clear-filters="resetFilters"
        >
          <template #empty>
            <div class="flex flex-col items-center gap-3 text-center">
              <PhTag :size="28" class="text-ink-3" aria-hidden="true" />
              <p class="text-small font-medium text-ink">Keine Anlagen vorhanden</p>
              <p class="text-label text-ink-3">
                Erfasse Geräte, Fahrzeuge oder Möbel über CHF 1’000, die du dauerhaft geschäftlich
                nutzt.
              </p>
              <Button @click="openCreateDialog">
                <PhPlus :size="16" />
                Erste Anlage erfassen
              </Button>
            </div>
          </template>

          <div class="overflow-x-auto flex-1">
            <table class="w-full text-small border-collapse">
              <thead class="sticky top-0 bg-surface z-10">
                <tr>
                  <th
                    class="px-3 py-2.5 text-left text-label font-medium text-ink-2 border-b border-line"
                  >
                    Name
                  </th>
                  <th
                    class="px-3 py-2.5 text-left text-label font-medium text-ink-2 border-b border-line"
                  >
                    Kaufdatum
                  </th>
                  <th
                    class="px-3 py-2.5 text-right text-label font-medium text-ink-2 border-b border-line"
                  >
                    Anschaffung
                  </th>
                  <th
                    class="px-3 py-2.5 text-right text-label font-medium text-ink-2 border-b border-line"
                  >
                    Abschr. p.a.
                  </th>
                  <th
                    class="px-3 py-2.5 text-right text-label font-medium text-ink-2 border-b border-line"
                  >
                    Buchwert
                  </th>
                  <th
                    class="px-3 py-2.5 text-right text-label font-medium text-ink-2 border-b border-line"
                    title="Geschäftlicher Anteil in %"
                  >
                    Gesch. %
                  </th>
                  <th
                    class="px-3 py-2.5 text-left text-label font-medium text-ink-2 border-b border-line"
                  >
                    Status
                  </th>
                  <th
                    class="px-3 py-2.5 text-left text-label font-medium text-ink-2 border-b border-line"
                  ></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="asset in filteredAssets"
                  :key="asset.id"
                  class="border-b border-line-subtle hover:bg-hover transition-colors duration-100 cursor-pointer"
                  @click="openDetailModal(asset)"
                >
                  <td class="px-3 py-2.5 font-medium text-ink">{{ asset.name }}</td>
                  <td class="px-3 py-2.5 text-ink-2">
                    {{ formatDate(asset.purchase_date) }}
                  </td>
                  <td class="px-3 py-2.5 text-right text-ink font-mono tabular-nums">
                    {{ formatCurrency(asset.purchase_price) }}
                  </td>
                  <td class="px-3 py-2.5 text-right text-ink-2 font-mono tabular-nums">
                    {{ formatCurrency(asset.annual_depreciation) }}
                  </td>
                  <td class="px-3 py-2.5 text-right text-ink font-mono tabular-nums">
                    {{ formatCurrency(asset.book_value) }}
                  </td>
                  <td class="px-3 py-2.5 text-right text-ink-2 font-mono tabular-nums">
                    {{ asset.business_use_percent }}%
                  </td>
                  <td class="px-3 py-2.5">
                    <StatusPill :variant="statusPillVariant(asset.status)">
                      {{ statusLabel(asset.status) }}
                    </StatusPill>
                  </td>
                  <td class="px-3 py-2.5" @click.stop>
                    <div class="flex items-center gap-1">
                      <IconButton
                        size="sm"
                        :icon="PhEye"
                        label="Details anzeigen"
                        @click="openDetailModal(asset)"
                      />
                      <IconButton
                        size="sm"
                        :icon="PhPencil"
                        label="Anlage bearbeiten"
                        @click="handleEditAsset(asset)"
                      />
                      <IconButton
                        size="sm"
                        v-if="asset.status === 'active'"
                        :icon="PhArrowSquareOut"
                        label="Anlage verkaufen"
                        @click="openSellDialog(asset)"
                      />
                      <IconButton
                        size="sm"
                        :icon="PhTrash"
                        label="Anlage löschen"
                        variant="danger"
                        @click="handleDeleteAsset(asset.id)"
                      />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </RecordList>
      </div>
    </div>

    <!-- Dialogs -->
    <AssetDialog
      :open="isAssetDialogOpen"
      :asset="editingAsset"
      @close="closeAssetDialog"
      @save="handleSaveAsset"
    />

    <AssetDetailModal
      :asset="detailAsset"
      :open="isDetailModalOpen"
      @close="closeDetailModal"
      @sell="openSellDialog"
      @edit="handleEditAsset"
      @delete="handleDeleteAsset"
    />

    <SellDialog
      :asset="sellAsset"
      :open="isSellDialogOpen"
      @close="closeSellDialog"
      @sell="handleSellAsset"
    />
  </PageShell>
</template>

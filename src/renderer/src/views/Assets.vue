<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus, Tag, Eye, Pencil, Trash2, DollarSign } from 'lucide-vue-next'
import { useAssets } from '../composables/useAssets'
import { useDialog } from '../composables/useDialog'
import type { Asset } from '../../../shared/types'
import { formatCurrency, formatDate } from '../lib/formatters'
import Button from '../components/ui/button/Button.vue'
import Badge from '../components/ui/Badge.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Input from '../components/ui/input/Input.vue'
import Select from '../components/ui/Select.vue'
import AssetDialog from '../components/assets/AssetDialog.vue'
import AssetDetailModal from '../components/assets/AssetDetailModal.vue'
import SellDialog from '../components/assets/SellDialog.vue'

const { assets, loading, load } = useAssets()
const dialog = useDialog()

const searchQuery = ref('')
const filterStatus = ref<'all' | 'active' | 'sold' | 'disposed'>('all')
const filterYear = ref<number | string>('')

const isAssetDialogOpen = ref(false)
const editingAsset = ref<Asset | null>(null)
const isDetailModalOpen = ref(false)
const detailAsset = ref<Asset | null>(null)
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

const filteredAssets = computed(() =>
  assets.value.filter((asset) => {
    if (filterStatus.value !== 'all' && asset.status !== filterStatus.value) return false
    if (filterYear.value) {
      const assetYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
      if (assetYear !== Number(filterYear.value)) return false
    }
    if (searchQuery.value) {
      const q = searchQuery.value.toLowerCase()
      if (!asset.name.toLowerCase().includes(q) && !asset.description?.toLowerCase().includes(q)) return false
    }
    return true
  })
)

const statusBadgeVariant = (status: string) => {
  if (status === 'sold') return 'warning'
  if (status === 'disposed') return 'danger'
  return 'neutral'
}

const statusLabel = (status: string) => {
  const labels: Record<string, string> = { active: 'Aktiv', sold: 'Verkauft', disposed: 'Ausgesondert' }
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

const openDetailModal = (asset: Asset) => {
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
    variant: 'danger',
  })
  if (!shouldDelete) return
  await window.api.assets.softDelete(id)
  closeDetailModal()
  await load()
}

const handleEditAsset = (asset: Asset) => {
  editingAsset.value = asset
  isAssetDialogOpen.value = true
}
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-7xl mx-auto space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text-primary">Anlagevermögen</h1>
        <p class="text-sm text-text-secondary mt-1">Verwaltung von Vermögensgegenständen</p>
      </div>
      <Button @click="openCreateDialog">
        <Plus class="w-4 h-4" aria-hidden="true" />
        Anlage erstellen
      </Button>
    </div>

    <!-- Filter bar -->
    <div class="flex flex-col sm:flex-row gap-3">
      <Input
        v-model="searchQuery"
        type="text"
        placeholder="Suche nach Name oder Beschreibung…"
        class="flex-1"
      />
      <Select v-model="filterStatus" class="w-full sm:w-44">
        <option value="all">Alle Status</option>
        <option value="active">Aktiv</option>
        <option value="sold">Verkauft</option>
        <option value="disposed">Ausgesondert</option>
      </Select>
      <Select v-model="filterYear" class="w-full sm:w-36">
        <option value="">Alle Jahre</option>
        <option v-for="year in purchaseYears" :key="year" :value="year">{{ year }}</option>
      </Select>
    </div>

    <!-- Table -->
    <div class="flex-1 flex flex-col bg-bg-surface border border-border rounded-lg overflow-hidden">
      <!-- Loading -->
      <div v-if="loading" class="overflow-x-auto flex-1">
        <table class="w-full text-sm border-collapse">
          <thead class="sticky top-0 bg-bg-surface z-10">
            <tr>
              <th v-for="i in 8" :key="`skeleton-head-${i}`" class="px-3 py-2.5 border-b border-border">
                <div class="h-3 bg-bg-hover rounded animate-pulse" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in 7" :key="`skeleton-row-${row}`" class="border-b border-border-subtle">
              <td v-for="col in 8" :key="`skeleton-cell-${row}-${col}`" class="px-3 py-3">
                <div class="h-4 bg-bg-hover rounded animate-pulse" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Empty — no assets at all -->
      <EmptyState
        v-else-if="assets.length === 0"
        :icon="Tag"
        title="Keine Anlagen vorhanden"
        description="Starten Sie, indem Sie eine neue Anlage erstellen."
      >
        <Button @click="openCreateDialog">
          <Plus class="w-4 h-4" />
          Anlage erstellen
        </Button>
      </EmptyState>

      <!-- Empty — filter no results -->
      <div
        v-else-if="filteredAssets.length === 0"
        class="flex-1 flex items-center justify-center py-16 text-sm text-text-muted"
      >
        Keine Anlagen für die aktuellen Filter.
      </div>

      <!-- Table -->
      <div v-else class="overflow-x-auto flex-1">
        <table class="w-full text-sm border-collapse">
          <thead class="sticky top-0 bg-bg-surface z-10">
            <tr>
              <th class="px-3 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Name</th>
              <th class="px-3 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Kaufdatum</th>
              <th class="px-3 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Anschaffung</th>
              <th class="px-3 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Abschr. p.a.</th>
              <th class="px-3 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Buchwert</th>
              <th class="px-3 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">BUP</th>
              <th class="px-3 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Status</th>
              <th class="px-3 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border"></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="asset in filteredAssets"
              :key="asset.id"
              class="border-b border-border-subtle hover:bg-bg-hover transition-colors duration-100 cursor-pointer"
              @click="openDetailModal(asset)"
            >
              <td class="px-3 py-2.5 font-medium text-text-primary">{{ asset.name }}</td>
              <td class="px-3 py-2.5 text-text-secondary">{{ formatDate(asset.purchase_date) }}</td>
              <td class="px-3 py-2.5 text-right text-text-primary font-mono tabular-nums">{{ formatCurrency(asset.purchase_price) }}</td>
              <td class="px-3 py-2.5 text-right text-text-secondary font-mono tabular-nums">{{ formatCurrency(asset.annual_depreciation) }}</td>
              <td class="px-3 py-2.5 text-right text-text-primary font-mono tabular-nums">{{ formatCurrency(asset.book_value) }}</td>
              <td class="px-3 py-2.5 text-right text-text-secondary font-mono tabular-nums">{{ asset.business_use_percent }}%</td>
              <td class="px-3 py-2.5">
                <Badge :variant="statusBadgeVariant(asset.status)">
                  {{ statusLabel(asset.status) }}
                </Badge>
              </td>
              <td class="px-3 py-2.5" @click.stop>
                <div class="flex items-center gap-1">
                  <button
                    @click="openDetailModal(asset)"
                    class="p-1.5 rounded text-text-muted hover:text-accent hover:bg-bg-hover transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Details anzeigen"
                  >
                    <Eye class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    @click="handleEditAsset(asset)"
                    class="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Anlage bearbeiten"
                  >
                    <Pencil class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    v-if="asset.status === 'active'"
                    @click="openSellDialog(asset)"
                    class="p-1.5 rounded text-text-muted hover:text-success hover:bg-bg-hover transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Anlage verkaufen"
                  >
                    <DollarSign class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    @click="handleDeleteAsset(asset.id)"
                    class="p-1.5 rounded text-text-muted hover:text-danger hover:bg-bg-hover transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Anlage löschen"
                  >
                    <Trash2 class="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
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
  </div>
</template>

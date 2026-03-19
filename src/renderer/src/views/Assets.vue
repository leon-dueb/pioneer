<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus, Trash2, Eye, Tag } from 'lucide-vue-next'
import { activeYear } from '../composables/useAppState'
import { useAssets } from '../composables/useAssets'
import type { Asset } from '../../../shared/types'
import AssetDialog from '../components/assets/AssetDialog.vue'
import AssetDetailModal from '../components/assets/AssetDetailModal.vue'
import SellDialog from '../components/assets/SellDialog.vue'

const { assets, loading, load } = useAssets()

const searchQuery = ref('')
const filterStatus = ref<'all' | 'active' | 'sold' | 'disposed'>('all')
const filterYear = ref<number | string>('')

const isAssetDialogOpen = ref(false)
const editingAsset = ref<Asset | null>(null)

const isDetailModalOpen = ref(false)
const detailAsset = ref<Asset | null>(null)

const isSellDialogOpen = ref(false)
const sellAsset = ref<Asset | null>(null)

// Get unique purchase years for filter
const purchaseYears = computed(() => {
  const years = new Set<number>()
  for (const asset of assets.value) {
    const year = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
    if (!Number.isNaN(year)) {
      years.add(year)
    }
  }
  return Array.from(years).sort((a, b) => b - a)
})

// Filter assets
const filteredAssets = computed(() => {
  return assets.value.filter((asset) => {
    // Status filter
    if (filterStatus.value !== 'all' && asset.status !== filterStatus.value) {
      return false
    }

    // Year filter
    if (filterYear.value) {
      const assetYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
      if (assetYear !== Number(filterYear.value)) {
        return false
      }
    }

    // Search query
    if (searchQuery.value) {
      const query = searchQuery.value.toLowerCase()
      if (!asset.name.toLowerCase().includes(query) && !asset.description?.toLowerCase().includes(query)) {
        return false
      }
    }

    return true
  })
})

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF'
  }).format(amount)
}

const formatDate = (value: string | null) => {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('de-CH')
}

type DepData = {
  depreciableBase: number
  annualDepreciation: number
  thisYear: number
  bookValue: number
}

function calcDepForAsset(asset: Asset): DepData {
  const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
  const depreciableBase = Math.round(asset.purchase_price * (asset.business_use_percent / 100) * 100) / 100
  const annualDepreciation = Math.round((depreciableBase / asset.useful_life_years) * 100) / 100
  const yearsElapsed = activeYear.value - purchaseYear + 1

  if (yearsElapsed <= 0) {
    return {
      depreciableBase,
      annualDepreciation,
      thisYear: 0,
      bookValue: depreciableBase
    }
  }

  const priorYears = yearsElapsed - 1
  const priorCumulative = Math.round(annualDepreciation * priorYears * 100) / 100
  const thisYearDepreciation = Math.max(
    0,
    Math.min(annualDepreciation, Math.round((depreciableBase - priorCumulative) * 100) / 100)
  )
  const totalCumulative = Math.round((priorCumulative + thisYearDepreciation) * 100) / 100
  const bookValue = Math.max(0, Math.round((depreciableBase - totalCumulative) * 100) / 100)

  return {
    depreciableBase,
    annualDepreciation,
    thisYear: thisYearDepreciation,
    bookValue
  }
}

const getStatusBadgeClass = (status: string) => {
  const classes: Record<string, string> = {
    active: 'bg-neutral-600/30 text-neutral-300 border-neutral-600',
    sold: 'bg-orange-500/10 text-orange-400 border-orange-500/30',
    disposed: 'bg-red-500/10 text-red-400 border-red-500/30'
  }
  return classes[status] || classes.active
}

const getStatusLabel = (status: string) => {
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
  if (!confirm('Anlage wirklich löschen?')) {
    return
  }
  await window.api.assets.softDelete(id)
  closeDetailModal()
  await load()
}

const handleEditAsset = (asset: Asset) => {
  editingAsset.value = asset
  isAssetDialogOpen.value = true
}

const depreciationMap = computed(() => {
  const map = new Map<number, DepData>()
  for (const asset of assets.value) {
    map.set(asset.id, calcDepForAsset(asset))
  }
  return map
})

const getDepData = (asset: Asset): DepData => {
  return depreciationMap.value.get(asset.id) ?? calcDepForAsset(asset)
}
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-7xl mx-auto space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold mb-2">Anlagevermögen</h1>
        <p class="text-neutral-400">Verwaltung von Vermögensgegenständen</p>
      </div>

      <button
        @click="openCreateDialog"
        class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2"
      >
        <Plus class="w-5 h-5" />
        Anlage erstellen
      </button>
    </div>

    <!-- Filter Bar -->
    <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-col md:flex-row gap-4">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="Suche nach Name oder Beschreibung..."
        class="flex-1 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
      />

      <select
        v-model="filterStatus"
        class="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
      >
        <option value="all">Alle Status</option>
        <option value="active">Aktiv</option>
        <option value="sold">Verkauft</option>
        <option value="disposed">Ausgesondert</option>
      </select>

      <select
        v-model="filterYear"
        class="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
      >
        <option value="">Alle Jahre</option>
        <option v-for="year in purchaseYears" :key="year" :value="year">
          {{ year }}
        </option>
      </select>
    </div>

    <!-- Table Container -->
    <div class="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden flex-1 flex flex-col">
      <!-- Loading State -->
      <div v-if="loading" class="flex-1 flex items-center justify-center p-12">
        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
      </div>

      <!-- Empty State -->
      <div
        v-else-if="assets.length === 0"
        class="flex-1 flex flex-col items-center justify-center p-12 text-center"
      >
        <Tag class="w-16 h-16 text-neutral-800 mb-4" />
        <h3 class="text-lg font-medium text-white mb-2">Keine Anlagen vorhanden</h3>
        <p class="text-neutral-500 max-w-md">
          Starten Sie, indem Sie eine neue Anlage erstellen.
        </p>
      </div>

      <!-- No Results State -->
      <div
        v-else-if="filteredAssets.length === 0"
        class="flex-1 flex items-center justify-center p-12 text-neutral-500"
      >
        Keine Anlagen für die aktuellen Filter.
      </div>

      <!-- Table -->
      <div v-else class="overflow-auto flex-1">
        <table class="w-full text-left border-collapse text-sm">
          <thead class="bg-neutral-950/50 sticky top-0 z-10">
            <tr>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Name</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Kaufdatum</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800 text-right">Anschaffung</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800 text-right">Abschreibung p.a.</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800 text-right">Buchwert</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">BUP</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Status</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Aktionen</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-neutral-800">
            <tr v-for="asset in filteredAssets" :key="asset.id" class="hover:bg-neutral-950/50 transition-colors">
              <td class="py-3 px-4 font-medium text-white">{{ asset.name }}</td>
              <td class="py-3 px-4 text-neutral-300">{{ formatDate(asset.purchase_date) }}</td>
              <td class="py-3 px-4 text-right text-neutral-300">{{ formatCurrency(asset.purchase_price) }}</td>
              <td class="py-3 px-4 text-right text-neutral-300">{{ formatCurrency(getDepData(asset).annualDepreciation) }}</td>
              <td class="py-3 px-4 text-right text-neutral-300">{{ formatCurrency(getDepData(asset).bookValue) }}</td>
              <td class="py-3 px-4 text-neutral-300">{{ asset.business_use_percent }}%</td>
              <td class="py-3 px-4">
                <span
                  :class="[
                    'inline-block px-2 py-1 rounded-md text-xs font-medium border',
                    getStatusBadgeClass(asset.status)
                  ]"
                >
                  {{ getStatusLabel(asset.status) }}
                </span>
              </td>
              <td class="py-3 px-4">
                <div class="flex gap-2">
                  <button
                    @click="openDetailModal(asset)"
                    title="Details"
                    class="text-neutral-400 hover:text-blue-400 transition-colors"
                  >
                    <Eye class="w-4 h-4" />
                  </button>
                  <button
                    @click="handleEditAsset(asset)"
                    title="Bearbeiten"
                    class="text-neutral-400 hover:text-yellow-400 transition-colors"
                  >
                    ✏️
                  </button>
                  <button
                    v-if="asset.status === 'active'"
                    @click="openSellDialog(asset)"
                    title="Verkaufen"
                    class="text-neutral-400 hover:text-green-400 transition-colors"
                  >
                    💰
                  </button>
                  <button
                    @click="handleDeleteAsset(asset.id)"
                    title="Löschen"
                    class="text-neutral-400 hover:text-red-400 transition-colors"
                  >
                    <Trash2 class="w-4 h-4" />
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


<script setup lang="ts">
import { computed } from 'vue'
import { X, Edit, Trash2, DollarSign } from 'lucide-vue-next'
import { activeYear } from '../../composables/useAppState'
import type { Asset } from '../../../../shared/types'

interface Props {
  open: boolean
  asset: Asset | null
}

interface Emits {
  (e: 'close'): void
  (e: 'edit', asset: Asset): void
  (e: 'delete', id: number): void
  (e: 'sell', asset: Asset): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

type ScheduleRow = {
  year: number
  annualDepreciation: number
  cumulative: number
  bookValue: number
  isCurrentYear: boolean
}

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

// Calculate depreciation for a specific year
const calcDepForYear = (asset: Asset, year: number) => {
  const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
  const depreciableBase = Math.round(asset.purchase_price * (asset.business_use_percent / 100) * 100) / 100
  const annualDepreciation = Math.round((depreciableBase / asset.useful_life_years) * 100) / 100
  const yearsElapsed = year - purchaseYear + 1

  if (yearsElapsed <= 0) {
    return {
      depreciableBase,
      annualDepreciation,
      thisYear: 0,
      bookValue: depreciableBase,
      cumulative: 0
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
    bookValue,
    cumulative: totalCumulative
  }
}

// Generate depreciation schedule
const depreciationSchedule = computed(() => {
  if (!props.asset) return [] as ScheduleRow[]

  const asset = props.asset
  const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
  const maxYear = purchaseYear + asset.useful_life_years + (asset.status === 'sold' ? 2 : 0)
  const schedule: ScheduleRow[] = []

  for (let year = purchaseYear; year <= maxYear; year++) {
    const data = calcDepForYear(asset, year)
    if (data && data.bookValue > 0) {
      schedule.push({
        year,
        annualDepreciation: data.annualDepreciation,
        cumulative: data.cumulative,
        bookValue: data.bookValue,
        isCurrentYear: year === activeYear.value
      })
    }
  }

  return schedule
})

const currentYearData = computed(() => {
  if (!props.asset) return null
  return calcDepForYear(props.asset, activeYear.value)
})

const currentAsset = computed(() => props.asset)

const handleEdit = (): void => {
  if (!currentAsset.value) return
  emit('edit', currentAsset.value)
}

const handleSell = (): void => {
  if (!currentAsset.value) return
  emit('sell', currentAsset.value)
}

const handleDelete = (): void => {
  if (!currentAsset.value) return
  emit('delete', currentAsset.value.id)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open && currentAsset" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-neutral-900 border border-neutral-800 rounded-xl max-w-3xl w-full mx-4 max-h-[90vh] overflow-y-auto flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between p-6 border-b border-neutral-800">
          <div class="flex-1">
            <h2 class="text-2xl font-bold text-white">{{ currentAsset?.name }}</h2>
            <p class="text-neutral-400 text-sm mt-1">
              Gekauft {{ formatDate(currentAsset?.purchase_date ?? null) }}
            </p>
          </div>
          <button
            @click="() => emit('close')"
            class="text-neutral-400 hover:text-white transition-colors"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <!-- Content -->
        <div class="flex-1 overflow-y-auto p-6 space-y-6">
          <!-- Summary Cards -->
          <div class="grid grid-cols-2 gap-4">
            <div class="bg-neutral-800/50 border border-neutral-700 rounded-lg p-4">
              <div class="text-neutral-400 text-sm">Anschaffungswert</div>
              <div class="text-2xl font-bold text-white mt-1">
                {{ formatCurrency(currentAsset?.purchase_price ?? 0) }}
              </div>
            </div>

            <div class="bg-neutral-800/50 border border-neutral-700 rounded-lg p-4">
              <div class="text-neutral-400 text-sm">Nutzungsdauer</div>
              <div class="text-2xl font-bold text-white mt-1">
                {{ currentAsset?.useful_life_years ?? 0 }} Jahre
              </div>
            </div>

            <div class="bg-neutral-800/50 border border-neutral-700 rounded-lg p-4">
              <div class="text-neutral-400 text-sm">Abschreibung p.a. (linear)</div>
              <div class="text-2xl font-bold text-white mt-1">
                {{ formatCurrency(currentYearData?.annualDepreciation ?? 0) }}
              </div>
            </div>

            <div class="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
              <div class="text-blue-300 text-sm">Aktueller Buchwert</div>
              <div class="text-2xl font-bold text-blue-300 mt-1">
                {{ formatCurrency(currentYearData?.bookValue ?? 0) }}
              </div>
            </div>
          </div>

          <!-- Asset Info -->
          <div class="space-y-2">
            <div class="flex justify-between">
              <span class="text-neutral-400">Betriebsanteil:</span>
              <span class="text-white font-medium">{{ currentAsset?.business_use_percent ?? 0 }}%</span>
            </div>
            <div class="flex justify-between">
              <span class="text-neutral-400">Status:</span>
              <span class="text-white font-medium">
                {{ currentAsset?.status === 'active' ? 'Aktiv' : currentAsset?.status === 'sold' ? 'Verkauft' : 'Ausgesondert' }}
              </span>
            </div>
            <div v-if="currentAsset?.status === 'sold'" class="flex justify-between">
              <span class="text-neutral-400">Verkauft:</span>
              <span class="text-white font-medium">{{ formatDate(currentAsset?.sold_at ?? null) }} für {{ formatCurrency(currentAsset?.sale_price ?? 0) }}</span>
            </div>
            <div v-if="currentAsset?.description" class="flex justify-between">
              <span class="text-neutral-400">Beschreibung:</span>
              <span class="text-white font-medium">{{ currentAsset?.description }}</span>
            </div>
          </div>

          <!-- Depreciation Schedule -->
          <div class="space-y-3">
            <h3 class="text-lg font-semibold text-white">Abschreibungsplan</h3>
            <div class="overflow-auto">
              <table class="w-full text-sm">
                <thead class="bg-neutral-950">
                  <tr>
                    <th class="py-2 px-3 text-left font-medium text-neutral-400 border-b border-neutral-800">Jahr</th>
                    <th class="py-2 px-3 text-right font-medium text-neutral-400 border-b border-neutral-800">Abschreibung</th>
                    <th class="py-2 px-3 text-right font-medium text-neutral-400 border-b border-neutral-800">Kumulativ</th>
                    <th class="py-2 px-3 text-right font-medium text-neutral-400 border-b border-neutral-800">Buchwert</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-neutral-800">
                  <tr
                    v-for="row in depreciationSchedule"
                    :key="row.year"
                    :class="{
                      'bg-blue-500/10 border-blue-500/30': row.isCurrentYear
                    }"
                  >
                    <td class="py-2 px-3 text-white font-medium">
                      {{ row.year }}
                      <span v-if="row.isCurrentYear" class="text-blue-400 text-xs ml-2">← aktuell</span>
                    </td>
                    <td class="py-2 px-3 text-right text-neutral-300">
                      {{ formatCurrency(row.annualDepreciation) }}
                    </td>
                    <td class="py-2 px-3 text-right text-neutral-300">
                      {{ formatCurrency(row.cumulative) }}
                    </td>
                    <td class="py-2 px-3 text-right text-white font-medium">
                      {{ formatCurrency(row.bookValue) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="flex gap-3 p-6 border-t border-neutral-800 bg-neutral-950">
          <button
            @click="() => emit('close')"
            class="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
          >
            Schließen
          </button>
          <button
            v-if="currentAsset?.status === 'active'"
            @click="handleSell"
            class="flex-1 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
          >
            <DollarSign class="w-4 h-4" />
            Verkaufen
          </button>
          <button
            @click="handleEdit"
            class="flex-1 bg-yellow-600 hover:bg-yellow-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
          >
            <Edit class="w-4 h-4" />
            Bearbeiten
          </button>
          <button
            @click="handleDelete"
            class="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
          >
            <Trash2 class="w-4 h-4" />
            Löschen
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

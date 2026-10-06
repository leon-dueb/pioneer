<script setup lang="ts">
import { computed } from 'vue'
import { PhPencilSimple, PhTrash, PhCurrencyCircleDollar } from '@phosphor-icons/vue'
import { activeYear } from '../../composables/useAppState'
import type { Asset, AssetWithDepreciation } from '../../../../shared/types'
import { formatCurrency, formatDate } from '../../lib/formatters'
import Modal from '../ui/Modal.vue'
import Button from '../ui/button/Button.vue'
import Badge from '../ui/Badge.vue'

interface Props {
  open: boolean
  /**
   * Carries the server's depreciation figures (annual_depreciation, book_value).
   * Those are authoritative: only the main process handles the sold-asset rules
   * (half-year in the sale year, zero book value afterwards).
   */
  asset: AssetWithDepreciation | null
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

/**
 * Local projection for the multi-year schedule table only — the IPC returns
 * figures for the active year alone, so the future rows have to be projected here.
 *
 * The headline "Abschreibung p.a." / "Buchwert" values must NOT come from this:
 * they use the server's annual_depreciation / book_value. This projection does
 * not model the sold-asset rules that main/lib/depreciation.ts applies (half-year
 * in the sale year, zero book value after), so rows for a sold asset overstate
 * the schedule. Fixing that properly needs a server-side schedule IPC.
 */
const calcDepForYear = (asset: Asset, year: number) => {
  const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
  const depreciableBase =
    Math.round(asset.purchase_price * (asset.business_use_percent / 100) * 100) / 100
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

const statusBadgeVariant = (status: string) => {
  if (status === 'sold') return 'warning' as const
  if (status === 'disposed') return 'danger' as const
  return 'neutral' as const
}

const statusLabel = (status: string) => {
  const labels: Record<string, string> = {
    active: 'Aktiv',
    sold: 'Verkauft',
    disposed: 'Ausgesondert'
  }
  return labels[status] || status
}
</script>

<template>
  <Modal :open="open && !!asset" :title="asset?.name" size="lg" @close="emit('close')">
    <template #body>
      <div v-if="asset" class="space-y-6">
        <!-- Summary cards -->
        <div class="grid grid-cols-2 gap-4">
          <div class="bg-bg-surface border border-border rounded-lg p-4">
            <p class="text-sm text-text-secondary">Anschaffungswert</p>
            <p class="text-xl font-bold text-text-primary mt-1 font-mono tabular-nums">
              {{ formatCurrency(asset.purchase_price) }}
            </p>
          </div>
          <div class="bg-bg-surface border border-border rounded-lg p-4">
            <p class="text-sm text-text-secondary">Nutzungsdauer</p>
            <p class="text-xl font-bold text-text-primary mt-1">
              {{ asset.useful_life_years }} Jahre
            </p>
          </div>
          <div class="bg-bg-surface border border-border rounded-lg p-4">
            <p class="text-sm text-text-secondary">Abschreibung p.a. (linear)</p>
            <p class="text-xl font-bold text-text-primary mt-1 font-mono tabular-nums">
              {{ formatCurrency(asset.annual_depreciation) }}
            </p>
          </div>
          <div class="bg-accent-bg border border-accent/20 rounded-lg p-4">
            <p class="text-sm text-accent">Aktueller Buchwert</p>
            <p class="text-xl font-bold text-accent mt-1 font-mono tabular-nums">
              {{ formatCurrency(asset.book_value) }}
            </p>
          </div>
        </div>

        <!-- Asset metadata -->
        <div class="space-y-2 text-sm">
          <div class="flex items-center justify-between py-1.5 border-b border-border-subtle">
            <span class="text-text-secondary">Kaufdatum</span>
            <span class="text-text-primary">{{ formatDate(asset.purchase_date) }}</span>
          </div>
          <div class="flex items-center justify-between py-1.5 border-b border-border-subtle">
            <span class="text-text-secondary">Betriebsanteil</span>
            <span class="text-text-primary font-medium">{{ asset.business_use_percent }}%</span>
          </div>
          <div class="flex items-center justify-between py-1.5 border-b border-border-subtle">
            <span class="text-text-secondary">Status</span>
            <Badge :variant="statusBadgeVariant(asset.status)">{{
              statusLabel(asset.status)
            }}</Badge>
          </div>
          <div
            v-if="asset.status === 'sold'"
            class="flex items-center justify-between py-1.5 border-b border-border-subtle"
          >
            <span class="text-text-secondary">Verkauft</span>
            <span class="text-text-primary">
              {{ formatDate(asset.sold_at ?? null) }} für
              {{ formatCurrency(asset.sale_price ?? 0) }}
            </span>
          </div>
          <div v-if="asset.description" class="flex items-start justify-between py-1.5">
            <span class="text-text-secondary">Beschreibung</span>
            <span class="text-text-primary text-right max-w-xs">{{ asset.description }}</span>
          </div>
        </div>

        <!-- Depreciation schedule -->
        <div>
          <h3 class="text-sm font-semibold text-text-primary mb-3">Abschreibungsplan</h3>
          <div class="overflow-x-auto rounded-lg border border-border">
            <table class="w-full text-sm border-collapse">
              <thead>
                <tr class="bg-bg-surface">
                  <th
                    class="text-left px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
                  >
                    Jahr
                  </th>
                  <th
                    class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
                  >
                    Abschreibung
                  </th>
                  <th
                    class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
                  >
                    Kumulativ
                  </th>
                  <th
                    class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
                  >
                    Buchwert
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in depreciationSchedule"
                  :key="row.year"
                  class="border-b border-border-subtle transition-colors"
                  :class="row.isCurrentYear ? 'bg-accent-bg' : 'hover:bg-bg-hover'"
                >
                  <td class="px-3 py-2.5 font-medium text-text-primary">
                    {{ row.year }}
                    <span v-if="row.isCurrentYear" class="text-accent text-xs ml-2">← aktuell</span>
                  </td>
                  <td class="px-3 py-2.5 text-right text-text-secondary font-mono tabular-nums">
                    {{ formatCurrency(row.annualDepreciation) }}
                  </td>
                  <td class="px-3 py-2.5 text-right text-text-secondary font-mono tabular-nums">
                    {{ formatCurrency(row.cumulative) }}
                  </td>
                  <td class="px-3 py-2.5 text-right text-text-primary font-mono tabular-nums">
                    {{ formatCurrency(row.bookValue) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <Button variant="ghost" @click="emit('close')">Schliessen</Button>
      <Button
        v-if="asset?.status === 'active'"
        variant="secondary"
        @click="asset && emit('sell', asset)"
      >
        <PhCurrencyCircleDollar class="w-4 h-4" aria-hidden="true" />
        Verkaufen
      </Button>
      <Button variant="secondary" @click="asset && emit('edit', asset)">
        <PhPencilSimple class="w-4 h-4" aria-hidden="true" />
        Bearbeiten
      </Button>
      <Button variant="danger" @click="asset && emit('delete', asset.id)">
        <PhTrash class="w-4 h-4" aria-hidden="true" />
        Löschen
      </Button>
    </template>
  </Modal>
</template>

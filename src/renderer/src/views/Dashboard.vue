<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { PhArrowCircleDown, PhArrowCircleUp, PhCaretLeft, PhCaretRight, PhFilePlus, PhWallet } from '@phosphor-icons/vue'
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js'
import { Bar, Doughnut, Line } from 'vue-chartjs'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { formatCurrency, formatCurrencyWhole } from '../lib/formatters'
import PageHeader from '../components/PageHeader.vue'
import Button from '../components/ui/button/Button.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import RollingCurrency from '../components/dashboard/RollingCurrency.vue'
import type { Project, Transaction } from '../../../shared/types'

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend
)

const router = useRouter()
const { transactions, loading } = useTransactions(activeYear)

const projects = ref<Project[]>([])
const timeRange = ref<'year' | 'month' | 'week'>('year')

const loadDependencies = async () => {
  projects.value = await window.api.settings.getActiveProjects()
}

onMounted(async () => {
  await loadDependencies()
})

const openCreateTransaction = async () => {
  await router.push({ path: '/buchung/neu', query: { source: 'dashboard' } })
}

const toEffectiveAmount = (entry: Transaction): number => {
  if (entry.type === 'expense') {
    return (entry.amount * entry.business_use_percent) / 100
  }
  return entry.amount
}

const currentDate = new Date()
const currentDateIso = currentDate.toISOString().split('T')[0]
const currentYear = currentDate.getFullYear()

const toIsoDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const minAllowedDate = computed(() => `${activeYear.value}-01-01`)
const maxAllowedDate = computed(() => {
  if (activeYear.value < currentYear) return `${activeYear.value}-12-31`
  if (activeYear.value > currentYear) return `${activeYear.value}-01-01`
  return currentDateIso
})

const clampIsoDate = (isoDate: string): string => {
  if (isoDate < minAllowedDate.value) return minAllowedDate.value
  if (isoDate > maxAllowedDate.value) return maxAllowedDate.value
  return isoDate
}

const getDefaultWeekAnchor = (year: number): string => {
  if (year < currentYear) return `${year}-12-31`
  if (year > currentYear) return `${year}-01-01`
  return currentDateIso
}

const getDefaultMonthIndex = (year: number): number => {
  if (year < currentYear) return 11
  if (year > currentYear) return 0
  return currentDate.getMonth()
}

const weekAnchorDate = ref(getDefaultWeekAnchor(activeYear.value))
const selectedMonthIndex = ref(getDefaultMonthIndex(activeYear.value))

const maxMonthIndex = computed(() => {
  if (activeYear.value < currentYear) return 11
  if (activeYear.value > currentYear) return 0
  return currentDate.getMonth()
})

const monthRangeBounds = computed(() => {
  const start = new Date(activeYear.value, selectedMonthIndex.value, 1)
  const naturalEnd = new Date(activeYear.value, selectedMonthIndex.value + 1, 0)
  const cappedEnd = new Date(maxAllowedDate.value)
  const end = naturalEnd > cappedEnd ? cappedEnd : naturalEnd

  return {
    startIso: toIsoDate(start),
    endIso: toIsoDate(end),
  }
})

const weekRangeBounds = computed(() => {
  const end = new Date(clampIsoDate(weekAnchorDate.value))
  const start = new Date(end)
  start.setDate(end.getDate() - 6)

  const minStart = new Date(minAllowedDate.value)
  if (start < minStart) start.setTime(minStart.getTime())

  return {
    startIso: toIsoDate(start),
    endIso: toIsoDate(end),
  }
})

const yearRangeBounds = computed(() => ({
  startIso: `${activeYear.value}-01-01`,
  endIso: maxAllowedDate.value,
}))

const allEntries = computed(() => transactions.value)

const periodEntries = computed(() => {
  const bounds =
    timeRange.value === 'year'
      ? yearRangeBounds.value
      : timeRange.value === 'month'
        ? monthRangeBounds.value
        : weekRangeBounds.value

  return allEntries.value.filter((entry) => entry.date >= bounds.startIso && entry.date <= bounds.endIso)
})

const timeRangeLabel = computed(() => {
  if (timeRange.value === 'week') return 'Woche'
  if (timeRange.value === 'month') return 'Monat'
  return 'Jahr bis Datum'
})

const periodDateLabel = computed(() => {
  if (timeRange.value === 'year') {
    return `${activeYear.value}`
  }

  if (timeRange.value === 'month') {
    const date = new Date(activeYear.value, selectedMonthIndex.value, 1)
    const month = new Intl.DateTimeFormat('de-CH', { month: 'long' }).format(date)
    return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${activeYear.value}`
  }

  const start = new Date(weekRangeBounds.value.startIso)
  const end = new Date(weekRangeBounds.value.endIso)

  const fmt = new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: '2-digit' })
  return `${fmt.format(start)} - ${fmt.format(end)}`
})

const canNavigateBackward = computed(() => {
  if (timeRange.value === 'month') return selectedMonthIndex.value > 0
  if (timeRange.value === 'week') return weekRangeBounds.value.startIso > minAllowedDate.value
  return false
})

const canNavigateForward = computed(() => {
  if (timeRange.value === 'month') return selectedMonthIndex.value < maxMonthIndex.value
  if (timeRange.value === 'week') return weekRangeBounds.value.endIso < maxAllowedDate.value
  return false
})

const navigatePeriod = (direction: -1 | 1) => {
  if (timeRange.value === 'month') {
    const nextIndex = selectedMonthIndex.value + direction
    selectedMonthIndex.value = Math.min(maxMonthIndex.value, Math.max(0, nextIndex))
    return
  }

  if (timeRange.value === 'week') {
    const anchor = new Date(weekAnchorDate.value)
    anchor.setDate(anchor.getDate() + 7 * direction)
    weekAnchorDate.value = clampIsoDate(toIsoDate(anchor))
  }
}

const resetRangeDate = () => {
  if (timeRange.value === 'month') {
    selectedMonthIndex.value = getDefaultMonthIndex(activeYear.value)
    return
  }

  if (timeRange.value === 'week') {
    weekAnchorDate.value = getDefaultWeekAnchor(activeYear.value)
  }
}

watch(
  () => activeYear.value,
  (nextYear) => {
    selectedMonthIndex.value = getDefaultMonthIndex(nextYear)
    weekAnchorDate.value = getDefaultWeekAnchor(nextYear)
  }
)

watch(
  () => timeRange.value,
  () => {
    if (timeRange.value === 'month') {
      selectedMonthIndex.value = Math.min(maxMonthIndex.value, Math.max(0, selectedMonthIndex.value))
    }

    if (timeRange.value === 'week') {
      weekAnchorDate.value = clampIsoDate(weekAnchorDate.value)
    }
  }
)

const periodSelectOptions = [
  { value: 'year', label: 'Year to date' },
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
] as const

const incomeTotal = computed(() =>
  periodEntries.value
    .filter((entry) => entry.type === 'income' || entry.type === 'private_einlage')
    .reduce((sum, entry) => sum + entry.amount, 0)
)

const expenseTotal = computed(() =>
  periodEntries.value
    .filter((entry) => entry.type === 'expense' || entry.type === 'capital_expenditure')
    .reduce((sum, entry) => sum + toEffectiveAmount(entry), 0)
)

const categoryDistribution = computed(() => {
  const buckets = new Map<string, number>()
  for (const entry of periodEntries.value) {
    const key = (entry.category_name || 'Ohne Kategorie').trim() || 'Ohne Kategorie'
    buckets.set(key, (buckets.get(key) || 0) + toEffectiveAmount(entry))
  }
  return Array.from(buckets.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
})

const accountTypeDistribution = computed(() => {
  const business = periodEntries.value
    .filter((entry) => entry.account_type === 'business')
    .reduce((sum, entry) => sum + toEffectiveAmount(entry), 0)

  const privateAmount = periodEntries.value
    .filter((entry) => entry.account_type === 'private')
    .reduce((sum, entry) => sum + toEffectiveAmount(entry), 0)

  return {
    business,
    private: privateAmount,
  }
})

const projectDistribution = computed(() => {
  const projectMap = new Map<string, number>()
  for (const entry of periodEntries.value) {
    if (!entry.project_id) continue
    projectMap.set(entry.project_id, (projectMap.get(entry.project_id) || 0) + toEffectiveAmount(entry))
  }

  return Array.from(projectMap.entries())
    .map(([projectId, amount]) => {
      const project = projects.value.find((item) => item.id === projectId)
      return { projectName: project?.name || projectId, amount }
    })
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8)
})

const dateTrend = computed(() => {
  const byDate = new Map<string, { income: number; expense: number }>()

  for (const entry of periodEntries.value) {
    const row = byDate.get(entry.date) || { income: 0, expense: 0 }
    if (entry.type === 'income' || entry.type === 'private_einlage') {
      row.income += entry.amount
    } else if (
      entry.type === 'expense' ||
      entry.type === 'capital_expenditure' ||
      entry.type === 'private_entnahme'
    ) {
      row.expense += toEffectiveAmount(entry)
    }
    byDate.set(entry.date, row)
  }

  return Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, amounts]) => ({ date, ...amounts }))
})

const runningBalanceTrend = computed(() => {
  let running = 0
  return dateTrend.value.map((row) => {
    running += row.income - row.expense
    return {
      date: row.date,
      runningBalance: running,
    }
  })
})

const accountBalances = computed(() => {
  const map = new Map<string, number>()
  for (const entry of periodEntries.value) {
    const key = entry.account_name || 'Unbekanntes Konto'
    const current = map.get(key) || 0

    if (entry.type === 'income' || entry.type === 'private_einlage') {
      map.set(key, current + entry.amount)
    } else {
      map.set(key, current - toEffectiveAmount(entry))
    }
  }

  return Array.from(map.entries())
    .map(([name, balance]) => ({ name, balance }))
    .sort((a, b) => b.balance - a.balance)
})

const accountBalanceSum = computed(() =>
  accountBalances.value.reduce((sum, item) => sum + item.balance, 0)
)

const accountTypeBalances = computed(() => {
  const business = periodEntries.value
    .filter((entry) => entry.account_type === 'business')
    .reduce((sum, entry) => {
      if (entry.type === 'income' || entry.type === 'private_einlage') {
        return sum + entry.amount
      }
      return sum - toEffectiveAmount(entry)
    }, 0)

  const privateAmount = periodEntries.value
    .filter((entry) => entry.account_type === 'private')
    .reduce((sum, entry) => {
      if (entry.type === 'income' || entry.type === 'private_einlage') {
        return sum + entry.amount
      }
      return sum - toEffectiveAmount(entry)
    }, 0)

  return { business, private: privateAmount }
})

const topAccountAbs = computed(() => {
  const max = Math.max(...accountBalances.value.map((item) => Math.abs(item.balance)), 0)
  return max > 0 ? max : 1
})

const formatChartDateLabel = (isoDate: string): string => {
  const d = new Date(isoDate)
  if (Number.isNaN(d.getTime())) return isoDate
  return new Intl.DateTimeFormat('de-CH', {
    day: '2-digit',
    month: '2-digit',
  }).format(d)
}

const currencyTickWhole = (value: string | number) => formatCurrencyWhole(Number(value))

const currencyAmount = (value: number): string =>
  formatCurrency(value).replace(/^CHF\s?/, '')

const categoryChartData = computed<ChartData<'bar'>>(() => ({
  labels: categoryDistribution.value.map((item) => item[0]),
  datasets: [
    {
      label: 'Betrag',
      data: categoryDistribution.value.map((item) => item[1]),
      backgroundColor: '#4f7cff',
      borderRadius: 8,
      maxBarThickness: 28,
    },
  ],
}))

const accountSplitChartData = computed<ChartData<'doughnut'>>(() => ({
  labels: ['Geschäftskonto', 'Privatkonto'],
  datasets: [
    {
      data: [accountTypeDistribution.value.business, accountTypeDistribution.value.private],
      backgroundColor: ['#4f7cff', '#a3aab8'],
      borderWidth: 0,
    },
  ],
}))

const projectChartData = computed<ChartData<'bar'>>(() => ({
  labels: projectDistribution.value.map((item) => item.projectName),
  datasets: [
    {
      label: 'Projektvolumen',
      data: projectDistribution.value.map((item) => item.amount),
      backgroundColor: '#243045',
      borderRadius: 8,
      maxBarThickness: 28,
    },
  ],
}))

const spendingVsIncomeData = computed<ChartData<'line'>>(() => ({
  labels: dateTrend.value.map((item) => formatChartDateLabel(item.date)),
  datasets: [
    {
      label: 'Einnahmen',
      data: dateTrend.value.map((item) => item.income),
      borderColor: '#16a34a',
      tension: 0.28,
      fill: false,
      pointRadius: 1,
      pointHoverRadius: 3,
    },
    {
      label: 'Ausgaben',
      data: dateTrend.value.map((item) => item.expense),
      borderColor: '#dc2626',
      tension: 0.28,
      fill: false,
      pointRadius: 1,
      pointHoverRadius: 3,
    },
    {
      label: 'Netto',
      data: runningBalanceTrend.value.map((item) => item.runningBalance),
      borderColor: '#5f6f85',
      borderWidth: 2.4,
      tension: 0.22,
      fill: false,
      pointRadius: 0,
      pointHoverRadius: 3,
      pointHitRadius: 12,
    },
  ],
}))

const incomeExpenseShareChartData = computed<ChartData<'doughnut'>>(() => ({
  labels: ['Einnahmen', 'Ausgaben'],
  datasets: [
    {
      data: [incomeTotal.value, expenseTotal.value],
      backgroundColor: ['#16a34a', '#dc2626'],
      borderWidth: 0,
    },
  ],
}))

const barOptions: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: {
    duration: 900,
    easing: 'easeOutQuart',
  },
  plugins: {
    legend: { display: false },
  },
  scales: {
    x: {
      ticks: { color: '#6b7280' },
      grid: { display: false },
    },
    y: {
      beginAtZero: true,
      ticks: {
        color: '#6b7280',
        callback: currencyTickWhole,
        maxTicksLimit: 5,
      },
      grid: {
        color: (context) => {
          const value = Number(context.tick.value)
          return value === 0 ? 'rgba(71, 85, 105, 0.44)' : 'rgba(107, 114, 128, 0.14)'
        },
        lineWidth: (context) => {
          const value = Number(context.tick.value)
          return value === 0 ? 2.2 : 1
        },
      },
    },
  },
}

const lineOptions: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: {
    duration: 1000,
    easing: 'easeOutQuart',
  },
  plugins: {
    legend: {
      labels: {
        color: '#6b7280',
        boxWidth: 12,
        boxHeight: 12,
      },
    },
  },
  scales: {
    x: {
      ticks: { color: '#6b7280', maxRotation: 0, autoSkip: true },
      grid: { display: false },
    },
    y: {
      beginAtZero: true,
      ticks: {
        color: '#6b7280',
        callback: currencyTickWhole,
        maxTicksLimit: 5,
      },
      grid: { color: 'rgba(107, 114, 128, 0.14)' },
    },
  },
}

const doughnutOptions: ChartOptions<'doughnut'> = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '64%',
  animation: {
    duration: 1000,
    easing: 'easeOutQuart',
  },
  plugins: {
    legend: {
      labels: {
        color: '#6b7280',
        boxWidth: 12,
        boxHeight: 12,
      },
    },
  },
}
</script>

<template>
  <div class="w-full p-8 pb-20 space-y-4">
    <PageHeader title="Übersicht" :subtitle="`${activeYear}`">
      <template #actions>
        <Button variant="primary" @click="openCreateTransaction">
          <PhFilePlus :size="16" aria-hidden="true" />
          Neue Buchung
        </Button>
      </template>
    </PageHeader>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p class="text-xs uppercase tracking-wide text-text-muted">Zeitraum</p>
        <p class="text-sm text-text-secondary">{{ timeRangeLabel }} · {{ periodDateLabel }}</p>
      </div>

      <div class="flex items-center gap-2">
        <div v-if="timeRange !== 'year'" class="inline-flex items-center rounded-full border border-border-subtle bg-bg-surface p-1 shadow-sm">
          <button
            type="button"
            class="rounded-full p-1.5 text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-40"
            :disabled="!canNavigateBackward"
            aria-label="Vorheriger Zeitraum"
            @click="navigatePeriod(-1)"
          >
            <PhCaretLeft :size="16" />
          </button>

          <button
            type="button"
            class="rounded-full px-2.5 py-1 text-xs text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
            @click="resetRangeDate"
          >
            Aktuell
          </button>

          <button
            type="button"
            class="rounded-full p-1.5 text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-40"
            :disabled="!canNavigateForward"
            aria-label="Nächster Zeitraum"
            @click="navigatePeriod(1)"
          >
            <PhCaretRight :size="16" />
          </button>
        </div>

        <div class="inline-flex rounded-full border border-border-subtle bg-bg-surface p-1 shadow-sm">
          <button
            v-for="option in periodSelectOptions"
            :key="option.value"
            type="button"
            class="rounded-full px-3 py-1.5 text-sm transition-colors"
            :class="timeRange === option.value ? 'bg-accent text-white' : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'"
            @click="timeRange = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div v-for="n in 5" :key="n" class="h-40 animate-pulse rounded-lg bg-bg-hover" />
    </div>

    <EmptyState
      v-else-if="allEntries.length === 0"
      :icon="PhWallet"
      title="Noch keine Buchungen vorhanden"
      :description="`Für ${activeYear} wurden noch keine Buchungen erfasst.`"
    >
      <Button variant="primary" @click="openCreateTransaction">
        <PhFilePlus :size="16" aria-hidden="true" />
        Erste Buchung erfassen
      </Button>
    </EmptyState>

    <div v-else class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <article class="metric-card">
          <p class="metric-label">Einnahmen</p>
          <p class="metric-value text-success"><RollingCurrency :value="incomeTotal" /></p>
          <p class="metric-sub"><PhArrowCircleUp :size="14" /> Zuflüsse im Zeitraum</p>
        </article>
        <article class="metric-card">
          <p class="metric-label">Ausgaben (effektiv)</p>
          <p class="metric-value text-danger"><RollingCurrency :value="expenseTotal" /></p>
          <p class="metric-sub"><PhArrowCircleDown :size="14" /> Abflüsse im Zeitraum</p>
        </article>
        <article class="metric-card">
          <p class="metric-label">Netto</p>
          <p class="metric-value" :class="incomeTotal - expenseTotal >= 0 ? 'text-success' : 'text-danger'">
            <RollingCurrency :value="incomeTotal - expenseTotal" />
          </p>
          <p class="metric-sub">Einnahmen minus Ausgaben im Zeitraum</p>
        </article>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <article class="chart-card md:col-span-2">
          <header class="chart-head">
            <h2>Geldfluss & Netto</h2>
            <p>Einnahmen, Ausgaben und laufendes Netto im Zeitraum</p>
          </header>
          <div class="chart-wrap h-[276px]">
            <Line :data="spendingVsIncomeData" :options="lineOptions" />
          </div>
        </article>

        <div class="flex flex-col gap-4">
          <article class="chart-card">
            <header class="chart-head">
              <h2>Privat vs Geschäft</h2>
              <p>Verteilung nach Kontotyp</p>
            </header>
            <div class="chart-wrap h-[126px]">
              <Doughnut :data="accountSplitChartData" :options="doughnutOptions" />
            </div>
          </article>

          <article class="chart-card">
            <header class="chart-head">
              <h2>Einnahmen vs Ausgaben</h2>
              <p>Anteil über das gesamte Jahr</p>
            </header>
            <div class="chart-wrap h-[126px]">
              <Doughnut :data="incomeExpenseShareChartData" :options="doughnutOptions" />
            </div>
          </article>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <article class="chart-card min-w-0">
          <header class="chart-head">
            <h2>Kontostände</h2>
            <p>Wichtigste Kennzahl: aktueller Stand je Konto im Zeitraum</p>
          </header>

          <div class="mb-4 grid grid-cols-1 2xl:grid-cols-3 gap-2.5">
            <div class="balance-kpi">
              <p class="balance-kpi-label">Gesamt</p>
              <p class="balance-kpi-value">
                <span class="currency-prefix">CHF</span>
                <span class="currency-amount">{{ currencyAmount(accountBalanceSum) }}</span>
              </p>
            </div>
            <div class="balance-kpi">
              <p class="balance-kpi-label">Geschäft</p>
              <p class="balance-kpi-value">
                <span class="currency-prefix">CHF</span>
                <span class="currency-amount">{{ currencyAmount(accountTypeBalances.business) }}</span>
              </p>
            </div>
            <div class="balance-kpi">
              <p class="balance-kpi-label">Privat</p>
              <p class="balance-kpi-value">
                <span class="currency-prefix">CHF</span>
                <span class="currency-amount">{{ currencyAmount(accountTypeBalances.private) }}</span>
              </p>
            </div>
          </div>

          <ul class="space-y-2">
            <li
              v-for="item in accountBalances"
              :key="item.name"
              class="rounded-md border border-border-subtle bg-bg px-3 py-2.5"
            >
              <div class="flex items-center justify-between gap-3">
                <span class="text-sm text-text-secondary truncate">{{ item.name }}</span>
                <span class="balance-row-value text-text-primary">
                  <span class="currency-prefix">CHF</span>
                  <span class="currency-amount">{{ currencyAmount(item.balance) }}</span>
                </span>
              </div>
              <div class="mt-2 h-1.5 w-full rounded-full bg-bg-hover">
                <div
                  class="h-full rounded-full bg-accent"
                  :style="{ width: `${Math.min(100, (Math.abs(item.balance) / topAccountAbs) * 100)}%` }"
                />
              </div>
            </li>
            <li v-if="accountBalances.length === 0" class="text-sm text-text-muted">
              Keine Kontostände verfügbar.
            </li>
          </ul>
        </article>

        <article class="chart-card">
          <header class="chart-head">
            <h2>Geldverteilung</h2>
            <p>Summen nach Kategorie</p>
          </header>
          <div class="chart-wrap h-[240px]">
            <Bar :data="categoryChartData" :options="barOptions" />
          </div>
        </article>

        <article class="chart-card">
          <header class="chart-head">
            <h2>Volumen nach Projekt</h2>
            <p>Top-Projekte im Jahr</p>
          </header>
          <div class="chart-wrap h-[240px]">
            <Bar :data="projectChartData" :options="barOptions" />
          </div>
        </article>
      </div>
    </div>
  </div>
</template>

<style scoped>
.metric-card {
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  border-radius: 10px;
  padding: 16px;
}

.metric-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.metric-value {
  margin-top: 6px;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.metric-value :deep(span) {
  display: inline-block;
}

.metric-sub {
  margin-top: 6px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.chart-card {
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  border-radius: 12px;
  padding: 14px;
}

.chart-head {
  margin-bottom: 10px;
}

.chart-head h2 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.chart-head p {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-muted);
}

.chart-wrap {
  position: relative;
}

.balance-kpi {
  border: 1px solid var(--border-subtle);
  background: var(--bg);
  border-radius: 10px;
  padding: 10px 12px;
}

.balance-kpi-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.balance-kpi-value {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 4px;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.balance-row-value {
  display: inline-flex;
  align-items: baseline;
  gap: 10px;
  font-size: 20px;
  line-height: 1;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.currency-prefix {
  font-size: 0.58em;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--text-secondary);
}

.currency-amount {
  letter-spacing: -0.01em;
}

@media (max-width: 1279px) {
  .balance-row-value {
    font-size: 18px;
  }
}
</style>

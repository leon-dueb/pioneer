<script setup lang="ts">
import { computed } from 'vue'
import {
  PhArrowCircleDown,
  PhArrowCircleUp,
  PhHandCoins,
  PhPlus,
  PhReceipt,
  PhWarningCircle,
  PhWallet,
} from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useInvoices } from '../composables/useInvoices'
import type { Transaction } from '../../../shared/types'
import { formatCurrency, formatDate, formatTransactionType, transactionTypeColor } from '../lib/formatters'
import DataTable from '../components/ui/DataTable.vue'
import Badge from '../components/ui/Badge.vue'
import Button from '../components/ui/button/Button.vue'
import PageHeader from '../components/PageHeader.vue'
import DashboardCard from '../components/dashboard/DashboardCard.vue'
import Icon from '../components/ui/Icon.vue'
import type { Column } from '../components/ui/DataTable.vue'

type TransactionWithEffective = Transaction & {
  amount_effective?: number
}

const { transactions, loading: transactionsLoading } = useTransactions(activeYear)
const { invoices, loading: invoicesLoading } = useInvoices(activeYear)
const router = useRouter()

const today = new Date()
const todayIso = today.toISOString().split('T')[0]

const ytdCutoff = computed(() => {
  const selectedYear = activeYear.value
  const currentYear = today.getFullYear()
  if (selectedYear < currentYear) return `${selectedYear}-12-31`
  if (selectedYear > currentYear) return `${selectedYear}-01-01`
  return todayIso
})

const transactionsYtd = computed(() =>
  transactions.value.filter((entry) => entry.date <= ytdCutoff.value)
)

const incomeYtd = computed(() =>
  transactionsYtd.value
    .filter((entry) => entry.type === 'income')
    .reduce((sum, entry) => sum + entry.amount, 0)
)

const expensesYtdEffective = computed(() =>
  transactionsYtd.value
    .filter((entry) => entry.type === 'expense')
    .reduce((sum, entry) => {
      const withEffective = entry as TransactionWithEffective
      if (typeof withEffective.amount_effective === 'number') {
        return sum + withEffective.amount_effective
      }
      return sum + (entry.amount * entry.business_use_percent) / 100
    }, 0)
)

const netProfitYtd = computed(() => incomeYtd.value - expensesYtdEffective.value)

const openInvoices = computed(() =>
  invoices.value.filter((invoice) => invoice.status === 'sent')
)

const openInvoicesCount = computed(() => openInvoices.value.length)

const openInvoicesTotal = computed(() =>
  openInvoices.value.reduce((sum, invoice) => sum + invoice.total, 0)
)

const overdueInvoices = computed(() =>
  openInvoices.value.filter((invoice) => invoice.due_date && invoice.due_date < todayIso)
)

const overdueInvoicesCount = computed(() => overdueInvoices.value.length)

const overdueInvoicesTotal = computed(() =>
  overdueInvoices.value.reduce((sum, invoice) => sum + invoice.total, 0)
)

const lastTransactions = computed(() =>
  [...transactions.value]
    .sort((a, b) => {
      const byDate = b.date.localeCompare(a.date)
      return byDate !== 0 ? byDate : b.id - a.id
    })
    .slice(0, 5)
)

const tableData = computed(() =>
  lastTransactions.value.map((t) => ({ ...t } as Record<string, unknown>))
)

const isLoading = computed(() => transactionsLoading.value || invoicesLoading.value)
const netProfitTone = computed(() => (netProfitYtd.value >= 0 ? 'income' : 'expense'))

const openInvoiceCreate = async () => {
  await router.push({ path: '/invoices/new' })
}

const openExpenseCreate = async () => {
  await router.push({ path: '/expenses/new' })
}

const columns: Column[] = [
  { key: 'date', label: 'Datum' },
  { key: 'type', label: 'Typ' },
  { key: 'description', label: 'Beschreibung' },
  { key: 'amount', label: 'Betrag', align: 'right' },
]
</script>

<template>
  <div class="p-8 pb-20 max-w-5xl mx-auto space-y-8">
    <PageHeader
      title="Dashboard"
      :subtitle="`Schnellstart und Kennzahlen fuer ${activeYear}`"
    />

    <!-- Quick Actions -->
    <div
      class="bg-bg-surface border border-border-subtle rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
    >
      <div>
        <h2 class="text-base font-semibold text-text-primary">Schnellaktionen</h2>
        <p class="text-sm text-text-secondary mt-1">
          Starte direkt mit den häufigsten Aufgaben.
        </p>
      </div>
      <div class="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
        <Button variant="primary" class="sm:min-w-[220px]" @click="openInvoiceCreate">
          <Icon :icon="PhPlus" :size="16" aria-hidden="true" />
          Neue Rechnung
        </Button>
        <Button variant="secondary" class="sm:min-w-[220px]" @click="openExpenseCreate">
          <Icon :icon="PhWallet" :size="16" aria-hidden="true" />
          Neue Ausgabe
        </Button>
      </div>
    </div>

    <!-- Loading skeleton -->
    <div v-if="isLoading" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      <div v-for="n in 4" :key="n" class="h-28 animate-pulse rounded-lg bg-bg-hover" />
    </div>

    <div v-else class="space-y-8">
      <!-- KPI Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <DashboardCard
          title="Einnahmen YTD"
          :value="formatCurrency(incomeYtd)"
          tone="income"
          :icon="PhArrowCircleUp"
        />

        <DashboardCard
          title="Ausgaben YTD (effektiv)"
          :value="formatCurrency(expensesYtdEffective)"
          tone="expense"
          :icon="PhArrowCircleDown"
        />

        <DashboardCard
          title="Netto-Gewinn YTD"
          :value="formatCurrency(netProfitYtd)"
          :tone="netProfitTone"
          :icon="PhHandCoins"
        />

        <DashboardCard
          title="Offene Rechnungen"
          :value="openInvoicesCount"
          :subtitle="formatCurrency(openInvoicesTotal)"
          tone="pending"
          :icon="PhReceipt"
        >
          <div v-if="overdueInvoicesCount > 0" class="mt-3">
            <Badge variant="danger">
              <Icon :icon="PhWarningCircle" :size="14" aria-hidden="true" />
              Überfällig: {{ overdueInvoicesCount }} ({{ formatCurrency(overdueInvoicesTotal) }})
            </Badge>
          </div>
        </DashboardCard>
      </div>

      <!-- Recent Transactions -->
      <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden">
        <div class="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
          <h2 class="text-base font-semibold text-text-primary">Letzte 5 Buchungen</h2>
          <span class="text-xs text-text-muted">Sortiert nach Datum</span>
        </div>
        <DataTable
          :columns="columns"
          :data="tableData"
          row-key="id"
          empty-text="Keine Buchungen für das ausgewählte Jahr vorhanden."
        >
          <template #cell-date="{ row }">
            <span class="text-sm text-text-secondary tabular-nums">
              {{ formatDate(row.date as string) }}
            </span>
          </template>
          <template #cell-type="{ row }">
            <Badge :variant="transactionTypeColor[row.type as string]">
              {{ formatTransactionType(row.type as string) }}
            </Badge>
          </template>
          <template #cell-description="{ row }">
            <span class="text-sm text-text-primary">
              {{ (row.description as string) || 'Ohne Beschreibung' }}
            </span>
          </template>
          <template #cell-amount="{ row }">
            <span
              class="text-sm font-medium tabular-nums"
              :class="row.type === 'income' ? 'text-success' : row.type === 'expense' ? 'text-danger' : 'text-text-primary'"
            >
              {{ formatCurrency(row.amount as number) }}
            </span>
          </template>
        </DataTable>
      </div>
    </div>
  </div>
</template>

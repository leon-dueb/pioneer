<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CircleAlert,
  HandCoins,
  Plus,
  Receipt,
  Wallet,
} from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useInvoices } from '../composables/useInvoices'
import type { Transaction } from '../../../shared/types'
import { formatCurrency, formatDate, formatTransactionType, transactionTypeColor } from '../lib/formatters'
import DataTable from '../components/ui/DataTable.vue'
import Badge from '../components/ui/Badge.vue'
import Button from '../components/ui/button/Button.vue'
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
    <!-- Page Header -->
    <div class="space-y-1">
      <h1 class="text-2xl font-bold text-text-primary">Dashboard</h1>
      <p class="text-sm text-text-secondary">Schnellstart und Kennzahlen für {{ activeYear }}</p>
    </div>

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
          <Plus class="w-4 h-4" aria-hidden="true" />
          Neue Rechnung
        </Button>
        <Button variant="secondary" class="sm:min-w-[220px]" @click="openExpenseCreate">
          <Wallet class="w-4 h-4" aria-hidden="true" />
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
        <!-- Income -->
        <div class="bg-bg-surface border border-border-subtle rounded-lg p-5">
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm font-medium text-text-secondary">Einnahmen YTD</span>
            <ArrowUpCircle class="w-5 h-5 text-success" aria-hidden="true" />
          </div>
          <p class="text-2xl font-semibold text-success tabular-nums">
            {{ formatCurrency(incomeYtd) }}
          </p>
        </div>

        <!-- Expenses -->
        <div class="bg-bg-surface border border-border-subtle rounded-lg p-5">
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm font-medium text-text-secondary">Ausgaben YTD (effektiv)</span>
            <ArrowDownCircle class="w-5 h-5 text-danger" aria-hidden="true" />
          </div>
          <p class="text-2xl font-semibold text-danger tabular-nums">
            {{ formatCurrency(expensesYtdEffective) }}
          </p>
        </div>

        <!-- Net Profit -->
        <div class="bg-bg-surface border border-border-subtle rounded-lg p-5">
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm font-medium text-text-secondary">Netto-Gewinn YTD</span>
            <HandCoins class="w-5 h-5 text-text-muted" aria-hidden="true" />
          </div>
          <p
            class="text-2xl font-semibold tabular-nums"
            :class="netProfitYtd >= 0 ? 'text-success' : 'text-danger'"
          >
            {{ formatCurrency(netProfitYtd) }}
          </p>
        </div>

        <!-- Open Invoices -->
        <div class="bg-bg-surface border border-border-subtle rounded-lg p-5">
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm font-medium text-text-secondary">Offene Rechnungen</span>
            <Receipt class="w-5 h-5 text-text-muted" aria-hidden="true" />
          </div>
          <p class="text-2xl font-semibold text-text-primary">{{ openInvoicesCount }}</p>
          <p class="text-sm text-text-secondary mt-1 tabular-nums">
            {{ formatCurrency(openInvoicesTotal) }}
          </p>
          <div v-if="overdueInvoicesCount > 0" class="mt-3">
            <Badge variant="danger">
              <CircleAlert class="w-3.5 h-3.5" aria-hidden="true" />
              Überfällig: {{ overdueInvoicesCount }} ({{ formatCurrency(overdueInvoicesTotal) }})
            </Badge>
          </div>
        </div>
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

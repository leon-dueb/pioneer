<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDownCircle, ArrowUpCircle, CircleAlert, HandCoins, Receipt } from 'lucide-vue-next'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useInvoices } from '../composables/useInvoices'
import type { Transaction } from '../../../shared/types'

type TransactionWithEffective = Transaction & {
  amount_effective?: number
}

const { transactions, loading: transactionsLoading } = useTransactions(activeYear)
const { invoices, loading: invoicesLoading } = useInvoices(activeYear)

const today = new Date()
const todayIso = today.toISOString().split('T')[0]

const ytdCutoff = computed(() => {
  const selectedYear = activeYear.value
  const currentYear = today.getFullYear()

  if (selectedYear < currentYear) {
    return `${selectedYear}-12-31`
  }

  if (selectedYear > currentYear) {
    return `${selectedYear}-01-01`
  }

  return todayIso
})

const transactionsYtd = computed(() => {
  return transactions.value.filter((entry) => entry.date <= ytdCutoff.value)
})

const incomeYtd = computed(() => {
  return transactionsYtd.value
    .filter((entry) => entry.type === 'income')
    .reduce((sum, entry) => sum + entry.amount, 0)
})

const expensesYtdEffective = computed(() => {
  return transactionsYtd.value
    .filter((entry) => entry.type === 'expense')
    .reduce((sum, entry) => {
      const withEffective = entry as TransactionWithEffective
      if (typeof withEffective.amount_effective === 'number') {
        return sum + withEffective.amount_effective
      }
      return sum + (entry.amount * entry.business_use_percent) / 100
    }, 0)
})

const netProfitYtd = computed(() => incomeYtd.value - expensesYtdEffective.value)

const openInvoices = computed(() => {
  return invoices.value.filter((invoice) => invoice.status === 'sent')
})

const openInvoicesCount = computed(() => openInvoices.value.length)

const openInvoicesTotal = computed(() => {
  return openInvoices.value.reduce((sum, invoice) => sum + invoice.total, 0)
})

const overdueInvoices = computed(() => {
  return openInvoices.value.filter((invoice) => invoice.due_date && invoice.due_date < todayIso)
})

const overdueInvoicesCount = computed(() => overdueInvoices.value.length)

const overdueInvoicesTotal = computed(() => {
  return overdueInvoices.value.reduce((sum, invoice) => sum + invoice.total, 0)
})

const lastTransactions = computed(() => {
  return [...transactions.value]
    .sort((a, b) => {
      const byDate = b.date.localeCompare(a.date)
      if (byDate !== 0) {
        return byDate
      }
      return b.id - a.id
    })
    .slice(0, 5)
})

const isLoading = computed(() => transactionsLoading.value || invoicesLoading.value)

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF'
  }).format(amount)
}

const formatDate = (date: string) => {
  return new Date(date).toLocaleDateString('de-CH')
}

const transactionTypeLabel = (type: string) => {
  const labels: Record<string, string> = {
    income: 'Einnahme',
    expense: 'Ausgabe',
    capital_expenditure: 'Investition',
    private_einlage: 'Privateinlage',
    private_entnahme: 'Privatentnahme'
  }

  return labels[type] || type
}
</script>

<template>
  <div class="p-8 pb-20 max-w-7xl mx-auto space-y-6">
    <div>
      <h1 class="text-3xl font-bold mb-2">Dashboard</h1>
      <p class="text-neutral-400">Kennzahlen für {{ activeYear }}</p>
    </div>

    <div v-if="isLoading" class="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
      <div class="h-6 w-40 animate-pulse rounded bg-neutral-800 mb-4"></div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div v-for="n in 4" :key="n" class="h-28 animate-pulse rounded-lg bg-neutral-800"></div>
      </div>
    </div>

    <div v-else class="space-y-6">
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <section class="rounded-xl border border-emerald-800/50 bg-emerald-950/20 p-5">
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm text-emerald-300">Einnahmen YTD</span>
            <ArrowUpCircle class="w-5 h-5 text-emerald-400" />
          </div>
          <p class="text-2xl font-semibold text-white">{{ formatCurrency(incomeYtd) }}</p>
        </section>

        <section class="rounded-xl border border-rose-800/50 bg-rose-950/20 p-5">
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm text-rose-300">Ausgaben YTD (effektiv)</span>
            <ArrowDownCircle class="w-5 h-5 text-rose-400" />
          </div>
          <p class="text-2xl font-semibold text-white">{{ formatCurrency(expensesYtdEffective) }}</p>
        </section>

        <section class="rounded-xl border border-sky-800/50 bg-sky-950/20 p-5">
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm text-sky-300">Netto-Gewinn YTD</span>
            <HandCoins class="w-5 h-5 text-sky-400" />
          </div>
          <p class="text-2xl font-semibold text-white">{{ formatCurrency(netProfitYtd) }}</p>
        </section>

        <section class="rounded-xl border border-neutral-700 bg-neutral-900 p-5">
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm text-neutral-300">Offene Rechnungen</span>
            <Receipt class="w-5 h-5 text-neutral-300" />
          </div>
          <p class="text-2xl font-semibold text-white">{{ openInvoicesCount }}</p>
          <p class="text-sm text-neutral-400 mt-1">{{ formatCurrency(openInvoicesTotal) }}</p>
          <div
            v-if="overdueInvoicesCount > 0"
            class="mt-3 inline-flex items-center gap-2 rounded-full border border-red-700/60 bg-red-950/30 px-2.5 py-1 text-xs text-red-300"
          >
            <CircleAlert class="w-3.5 h-3.5" />
            Überfällig: {{ overdueInvoicesCount }} ({{ formatCurrency(overdueInvoicesTotal) }})
          </div>
        </section>
      </div>

      <section class="rounded-xl border border-neutral-800 bg-neutral-900 overflow-hidden">
        <div class="px-5 py-4 border-b border-neutral-800 flex items-center justify-between">
          <h2 class="text-lg font-semibold text-white">Letzte 5 Buchungen</h2>
          <span class="text-xs text-neutral-500">Sortiert nach Datum</span>
        </div>

        <div v-if="lastTransactions.length === 0" class="px-5 py-8 text-sm text-neutral-500">
          Keine Buchungen für das ausgewählte Jahr vorhanden.
        </div>

        <table v-else class="w-full text-left text-sm">
          <thead class="bg-neutral-950/40 text-neutral-400">
            <tr>
              <th class="px-5 py-3 font-medium">Datum</th>
              <th class="px-5 py-3 font-medium">Typ</th>
              <th class="px-5 py-3 font-medium">Beschreibung</th>
              <th class="px-5 py-3 font-medium text-right">Betrag</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="entry in lastTransactions"
              :key="entry.id"
              class="border-t border-neutral-800/80"
            >
              <td class="px-5 py-3 text-neutral-300">{{ formatDate(entry.date) }}</td>
              <td class="px-5 py-3 text-neutral-300">{{ transactionTypeLabel(entry.type) }}</td>
              <td class="px-5 py-3 text-neutral-200">{{ entry.description || 'Ohne Beschreibung' }}</td>
              <td class="px-5 py-3 text-right font-medium text-white">
                {{ formatCurrency(entry.amount) }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useAssets } from '../composables/useAssets'
import { useInvoices } from '../composables/useInvoices'
import type { Asset, YearEndSnapshot } from '../../../shared/types'

type YearEndTab = 'income' | 'expenses' | 'depreciation' | 'private' | 'networth' | 'formular14' | 'ahv'

type CategoryBreakdownRow = {
  category: string
  grossDeductible: number
  effectiveDeductible: number
  privateShare: number
  nonDeductible: number
}

type DepreciationRow = {
  asset: Asset
  depreciableBase: number
  annualDepreciation: number
  priorTotal: number
  thisYear: number
  bookValue: number
}

const tabs: Array<{ id: YearEndTab; label: string }> = [
  { id: 'income', label: '1 Einnahmen' },
  { id: 'expenses', label: '2 Ausgaben' },
  { id: 'depreciation', label: '3 Abschreibungen' },
  { id: 'private', label: '4 Privatkonto' },
  { id: 'networth', label: '5 Vermoegenslage' },
  { id: 'formular14', label: '6 Formular 14' },
  { id: 'ahv', label: '7 AHV' }
]

const selectedTab = ref<YearEndTab>('income')

const { transactions, loading: loadingTransactions, load: loadTransactions } = useTransactions(activeYear)
const { assets, loading: loadingAssets, load: loadAssets } = useAssets()
const { invoices, loading: loadingInvoices, load: loadInvoices } = useInvoices(activeYear)

const previousYearRef = ref(activeYear.value - 1)
const {
  invoices: previousYearInvoices,
  loading: loadingPreviousYearInvoices,
  load: loadPreviousYearInvoices
} = useInvoices(previousYearRef)

const currentSnapshot = ref<YearEndSnapshot | null>(null)
const previousSnapshot = ref<YearEndSnapshot | null>(null)
const loadingSnapshots = ref(false)
const savingSnapshot = ref(false)
const exportingPdf = ref(false)
const exportingExcel = ref(false)
const feedback = ref<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)

const snapshotForm = ref({
  bank_balance: 0,
  receivables_end: 0,
  supplier_payables: 0,
  notes: ''
})

const ahvProfitInput = ref<number | null>(null)

const setFeedback = (type: 'success' | 'error' | 'info', message: string) => {
  feedback.value = { type, message }
}

const round2 = (value: number) => Math.round(value * 100) / 100
const roundWhole = (value: number) => Math.round(value)

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value)

const formatCurrencyWhole = (value: number) =>
  new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(roundWhole(value))

const formatDateTime = (value: string | null) => {
  if (!value) return '-'
  return new Date(value).toLocaleString('de-CH')
}

const isFinalized = computed(() => Boolean(currentSnapshot.value?.finalized_at))
const loading = computed(
  () =>
    loadingTransactions.value ||
    loadingAssets.value ||
    loadingInvoices.value ||
    loadingPreviousYearInvoices.value ||
    loadingSnapshots.value
)

const incomeTotal = computed(() => {
  return round2(
    transactions.value
      .filter((tx) => tx.type === 'income')
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
})

const deductibleExpensesGross = computed(() => {
  return round2(
    transactions.value
      .filter((tx) => tx.type === 'expense' && tx.is_deductible === 1)
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
})

const deductibleExpensesEffective = computed(() => {
  return round2(
    transactions.value
      .filter((tx) => tx.type === 'expense' && tx.is_deductible === 1)
      .reduce((sum, tx) => sum + tx.amount * (tx.business_use_percent / 100), 0)
  )
})

const privateShareExpenses = computed(() => {
  return round2(deductibleExpensesGross.value - deductibleExpensesEffective.value)
})

const nonDeductibleExpenses = computed(() => {
  return round2(
    transactions.value
      .filter((tx) => tx.type === 'expense' && tx.is_deductible === 0)
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
})

const categoryBreakdown = computed<CategoryBreakdownRow[]>(() => {
  const rows = new Map<string, CategoryBreakdownRow>()

  for (const tx of transactions.value) {
    if (tx.type !== 'expense') continue
    const key = tx.category_name || 'Ohne Kategorie'
    const row =
      rows.get(key) || {
        category: key,
        grossDeductible: 0,
        effectiveDeductible: 0,
        privateShare: 0,
        nonDeductible: 0
      }

    if (tx.is_deductible === 1) {
      row.grossDeductible += tx.amount
      row.effectiveDeductible += tx.amount * (tx.business_use_percent / 100)
      row.privateShare += tx.amount - tx.amount * (tx.business_use_percent / 100)
    } else {
      row.nonDeductible += tx.amount
    }

    rows.set(key, row)
  }

  return Array.from(rows.values())
    .map((row) => ({
      ...row,
      grossDeductible: round2(row.grossDeductible),
      effectiveDeductible: round2(row.effectiveDeductible),
      privateShare: round2(row.privateShare),
      nonDeductible: round2(row.nonDeductible)
    }))
    .sort((a, b) => a.category.localeCompare(b.category))
})

function calcDepreciationForYear(asset: Asset, year: number): DepreciationRow {
  const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
  const soldYear = asset.sold_at ? Number.parseInt(asset.sold_at.slice(0, 4), 10) : null

  const depreciableBase = round2(asset.purchase_price * (asset.business_use_percent / 100))
  const annualDepreciation = round2(depreciableBase / asset.useful_life_years)

  if (year < purchaseYear) {
    return {
      asset,
      depreciableBase,
      annualDepreciation,
      priorTotal: 0,
      thisYear: 0,
      bookValue: depreciableBase
    }
  }

  if (asset.status === 'sold' && soldYear && soldYear < year) {
    const totalUntilSale = Math.min(annualDepreciation * (soldYear - purchaseYear + 1), depreciableBase)
    return {
      asset,
      depreciableBase,
      annualDepreciation,
      priorTotal: round2(totalUntilSale),
      thisYear: 0,
      bookValue: 0
    }
  }

  const yearsElapsed = year - purchaseYear + 1
  const priorTotal = Math.min(annualDepreciation * (yearsElapsed - 1), depreciableBase)
  const thisYear = Math.min(annualDepreciation, Math.max(0, depreciableBase - priorTotal))
  const cumulative = Math.min(annualDepreciation * yearsElapsed, depreciableBase)
  const bookValue = Math.max(0, depreciableBase - cumulative)

  return {
    asset,
    depreciableBase: round2(depreciableBase),
    annualDepreciation: round2(annualDepreciation),
    priorTotal: round2(priorTotal),
    thisYear: round2(thisYear),
    bookValue: round2(bookValue)
  }
}

const depreciationRows = computed<DepreciationRow[]>(() => {
  return assets.value
    .filter((asset) => {
      const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
      return purchaseYear <= activeYear.value && (asset.status === 'active' || asset.status === 'sold')
    })
    .map((asset) => calcDepreciationForYear(asset, activeYear.value))
    .sort((a, b) => a.asset.name.localeCompare(b.asset.name))
})

const depreciationTotal = computed(() => {
  return round2(depreciationRows.value.reduce((sum, row) => sum + row.thisYear, 0))
})

const privateDepositsExplicit = computed(() => {
  return round2(
    transactions.value
      .filter((tx) => tx.type === 'private_einlage')
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
})

const privateDepositsImplicit = computed(() => {
  return round2(
    transactions.value
      .filter(
        (tx) =>
          (tx.type === 'expense' || tx.type === 'capital_expenditure') && tx.account_type === 'private'
      )
      .reduce((sum, tx) => sum + tx.amount * (tx.business_use_percent / 100), 0)
  )
})

const privateWithdrawals = computed(() => {
  return round2(
    transactions.value
      .filter((tx) => tx.type === 'private_entnahme')
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
})

const privateNetMovement = computed(() => {
  return round2(privateDepositsExplicit.value + privateDepositsImplicit.value - privateWithdrawals.value)
})

const computedReceivablesCurrent = computed(() => {
  const endDate = `${activeYear.value}-12-31`
  return round2(
    invoices.value
      .filter((invoice) => invoice.status === 'sent' && invoice.date <= endDate)
      .reduce((sum, invoice) => sum + invoice.total, 0)
  )
})

const hasPreviousSnapshot = computed(() => Boolean(previousSnapshot.value))
const hasPreviousSentInvoices = computed(() => {
  return previousYearInvoices.value.some((invoice) => invoice.status === 'sent')
})

const requiresFirstYearSetup = computed(() => {
  return !hasPreviousSnapshot.value && !hasPreviousSentInvoices.value
})

const assetBookValueActive = computed(() => {
  return round2(
    assets.value
      .filter((asset) => {
        const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
        return asset.status === 'active' && purchaseYear <= activeYear.value
      })
      .reduce((sum, asset) => sum + calcDepreciationForYear(asset, activeYear.value).bookValue, 0)
  )
})

const businessNetWorth = computed(() => {
  return round2(
    snapshotForm.value.bank_balance +
      snapshotForm.value.receivables_end -
      snapshotForm.value.supplier_payables +
      assetBookValueActive.value
  )
})

const previousReceivablesEnd = computed(() => {
  if (!previousSnapshot.value) return 0
  return previousSnapshot.value.receivables_end ?? 0
})

const currentSupplierPayables = computed(() => snapshotForm.value.supplier_payables || 0)
const previousSupplierPayables = computed(() => previousSnapshot.value?.supplier_payables ?? 0)

const formularUmsatz = computed(() => {
  return round2(
    incomeTotal.value + snapshotForm.value.receivables_end - previousReceivablesEnd.value
  )
})

const formularBruttogewinn = computed(() => formularUmsatz.value)

const supplierPayablesDiff = computed(() => {
  return round2(currentSupplierPayables.value - previousSupplierPayables.value)
})

const formularGeschaeftsausgabenBrutto = computed(() => {
  return round2(
    deductibleExpensesGross.value + depreciationTotal.value + supplierPayablesDiff.value
  )
})

const formularPrivatanteileAbzug = computed(() => privateShareExpenses.value)

const formularGeschaeftsunkosten = computed(() => {
  return round2(formularGeschaeftsausgabenBrutto.value - formularPrivatanteileAbzug.value)
})

const formularGewinn = computed(() => {
  return round2(formularBruttogewinn.value - formularGeschaeftsunkosten.value)
})

const effectiveAhvProfit = computed(() => {
  if (ahvProfitInput.value === null || Number.isNaN(ahvProfitInput.value)) {
    return formularGewinn.value
  }
  return ahvProfitInput.value
})

const ahvRate = computed(() => {
  const income = effectiveAhvProfit.value
  if (income <= 10100) return 0
  if (income > 60500) return 0.1

  const minRate = 0.05371
  const maxRate = 0.1
  const progress = (income - 10101) / (60500 - 10101)
  return minRate + (maxRate - minRate) * progress
})

const ahvContribution = computed(() => {
  const income = effectiveAhvProfit.value
  if (income <= 10100) return 530
  return round2(income * ahvRate.value)
})

const fakContribution = computed(() => round2(effectiveAhvProfit.value * 0.013))

const ahvEstimatedTotal = computed(() => round2(ahvContribution.value + fakContribution.value))

function hydrateSnapshotForm(): void {
  snapshotForm.value = {
    bank_balance: currentSnapshot.value?.bank_balance ?? 0,
    receivables_end: currentSnapshot.value?.receivables_end ?? computedReceivablesCurrent.value,
    supplier_payables: currentSnapshot.value?.supplier_payables ?? 0,
    notes: currentSnapshot.value?.notes ?? ''
  }
}

async function loadSnapshots(): Promise<void> {
  loadingSnapshots.value = true
  try {
    currentSnapshot.value = await window.api.yearEnd.get(activeYear.value)
    previousSnapshot.value = await window.api.yearEnd.get(previousYearRef.value)
    hydrateSnapshotForm()
  } finally {
    loadingSnapshots.value = false
  }
}

async function reloadAll(): Promise<void> {
  await Promise.all([
    loadTransactions(),
    loadAssets(),
    loadInvoices(),
    loadPreviousYearInvoices(),
    loadSnapshots()
  ])
}

function ensureNumber(value: number, fallback = 0): number {
  if (!Number.isFinite(value)) return fallback
  return value
}

async function saveSnapshot(): Promise<void> {
  if (isFinalized.value) {
    setFeedback('error', `Jahr ${activeYear.value} ist finalisiert und schreibgeschuetzt.`)
    return
  }

  savingSnapshot.value = true
  try {
    const result = await window.api.yearEnd.upsert(activeYear.value, {
      bank_balance: ensureNumber(snapshotForm.value.bank_balance),
      receivables_end: ensureNumber(snapshotForm.value.receivables_end),
      supplier_payables: ensureNumber(snapshotForm.value.supplier_payables),
      notes: snapshotForm.value.notes?.trim() || null
    })

    currentSnapshot.value = result
    setFeedback('success', `Snapshot fuer ${activeYear.value} gespeichert.`)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Snapshot konnte nicht gespeichert werden.'
    setFeedback('error', message)
  } finally {
    savingSnapshot.value = false
  }
}

async function finalizeYear(): Promise<void> {
  if (requiresFirstYearSetup.value) {
    setFeedback(
      'error',
      `Vorjahr ${previousYearRef.value} fehlt. Bitte zuerst ein Vorjahres-Snapshot erstellen.`
    )
    return
  }

  savingSnapshot.value = true
  try {
    await window.api.yearEnd.upsert(activeYear.value, {
      bank_balance: ensureNumber(snapshotForm.value.bank_balance),
      receivables_end: ensureNumber(snapshotForm.value.receivables_end),
      supplier_payables: ensureNumber(snapshotForm.value.supplier_payables),
      notes: snapshotForm.value.notes?.trim() || null
    })

    const result = await window.api.yearEnd.finalize(activeYear.value)
    currentSnapshot.value = result
    setFeedback('success', `Jahresabschluss ${activeYear.value} wurde finalisiert.`)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Finalisierung fehlgeschlagen.'
    setFeedback('error', message)
  } finally {
    savingSnapshot.value = false
  }
}

async function unfinalizeYear(): Promise<void> {
  if (!confirm(`Finalisierung fuer ${activeYear.value} wirklich aufheben?`)) {
    return
  }

  savingSnapshot.value = true
  try {
    const result = await window.api.yearEnd.unfinalize(activeYear.value)
    currentSnapshot.value = result
    setFeedback('info', `Finalisierung fuer ${activeYear.value} wurde aufgehoben.`)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Entsperren fehlgeschlagen.'
    setFeedback('error', message)
  } finally {
    savingSnapshot.value = false
  }
}

async function createPreviousYearSnapshot(): Promise<void> {
  savingSnapshot.value = true
  try {
    await window.api.yearEnd.upsert(previousYearRef.value, {
      bank_balance: 0,
      receivables_end: 0,
      supplier_payables: 0,
      notes: 'Automatisch angelegt als Vorjahres-Basis.'
    })

    previousSnapshot.value = await window.api.yearEnd.get(previousYearRef.value)
    setFeedback('success', `Vorjahres-Snapshot ${previousYearRef.value} wurde erstellt.`)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Vorjahres-Snapshot konnte nicht erstellt werden.'
    setFeedback('error', message)
  } finally {
    savingSnapshot.value = false
  }
}

const applyComputedReceivables = () => {
  snapshotForm.value.receivables_end = computedReceivablesCurrent.value
}

async function exportYearEndPdf(): Promise<void> {
  exportingPdf.value = true
  try {
    const result = await window.api.exports.yearEndPdf(activeYear.value)
    setFeedback('success', `PDF Export erstellt: ${result.file_path}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'PDF Export fehlgeschlagen.'
    setFeedback('error', message)
  } finally {
    exportingPdf.value = false
  }
}

async function exportExcel(): Promise<void> {
  exportingExcel.value = true
  try {
    const result = await window.api.exports.excel(activeYear.value)
    setFeedback('success', `Excel Export erstellt: ${result.file_path}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Excel Export fehlgeschlagen.'
    setFeedback('error', message)
  } finally {
    exportingExcel.value = false
  }
}

onMounted(async () => {
  await loadSnapshots()
})

watch(activeYear, async (year) => {
  previousYearRef.value = year - 1
  await reloadAll()
  selectedTab.value = 'income'
})

watch(computedReceivablesCurrent, (next) => {
  if (!currentSnapshot.value) {
    snapshotForm.value.receivables_end = next
  }
})
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-7xl mx-auto space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold mb-2">Jahresabschluss {{ activeYear }}</h1>
        <p class="text-neutral-400">Steuerlogik nach Formular 14 Sektion B</p>
      </div>
      <div class="flex items-center gap-3">
        <button
          class="bg-slate-700 hover:bg-slate-600 text-white px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
          :disabled="exportingPdf || loading"
          @click="exportYearEndPdf"
        >
          {{ exportingPdf ? 'PDF wird erstellt...' : 'PDF Beilagen exportieren' }}
        </button>
        <button
          class="bg-indigo-700 hover:bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
          :disabled="exportingExcel || loading"
          @click="exportExcel"
        >
          {{ exportingExcel ? 'Excel wird erstellt...' : 'Excel exportieren' }}
        </button>
        <div class="text-right text-sm text-neutral-400">
          <p>Status: <span :class="isFinalized ? 'text-emerald-400' : 'text-amber-300'">{{ isFinalized ? 'Finalisiert' : 'Offen' }}</span></p>
          <p v-if="currentSnapshot">Finalisiert am: {{ formatDateTime(currentSnapshot.finalized_at) }}</p>
        </div>
      </div>
    </div>

    <div
      v-if="requiresFirstYearSetup"
      class="rounded-xl border border-red-700/50 bg-red-950/20 p-4 text-red-200"
    >
      <p class="font-semibold mb-1">Vorjahres-Snapshot erforderlich</p>
      <p class="text-sm mb-3">
        Fuer {{ previousYearRef }} existiert kein Snapshot und keine offenen Rechnungen. Damit Tab 6 korrekt berechnet werden kann, muss zuerst ein Vorjahres-Snapshot angelegt werden.
      </p>
      <button
        class="bg-red-700 hover:bg-red-600 text-white px-3 py-2 rounded-lg text-sm font-medium transition-colors"
        :disabled="savingSnapshot"
        @click="createPreviousYearSnapshot"
      >
        Vorjahres-Snapshot {{ previousYearRef }} erstellen
      </button>
    </div>

    <div
      v-if="feedback"
      class="rounded-xl border px-4 py-3 text-sm"
      :class="
        feedback.type === 'success'
          ? 'border-emerald-700/50 bg-emerald-950/20 text-emerald-300'
          : feedback.type === 'error'
            ? 'border-red-700/50 bg-red-950/20 text-red-300'
            : 'border-blue-700/50 bg-blue-950/20 text-blue-300'
      "
    >
      {{ feedback.message }}
    </div>

    <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-2 flex flex-wrap gap-2">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        class="px-3 py-2 rounded-lg text-sm font-medium transition-colors"
        :class="
          selectedTab === tab.id
            ? 'bg-blue-600 text-white'
            : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
        "
        @click="selectedTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <div v-if="loading" class="bg-neutral-900 border border-neutral-800 rounded-xl p-12 flex justify-center">
      <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
    </div>

    <div v-else class="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-6">
      <template v-if="selectedTab === 'income'">
        <h2 class="text-xl font-semibold">Tab 1: Einnahmen</h2>
        <p class="text-neutral-400 text-sm">Summe aller Einnahmen im Jahr {{ activeYear }}</p>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-sm text-neutral-400">Einnahmen Total</p>
            <p class="text-2xl font-bold text-emerald-400 mt-1">{{ formatCurrency(incomeTotal) }}</p>
          </div>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-sm text-neutral-400">Finalisierungsstatus</p>
            <p class="text-lg font-semibold mt-1" :class="isFinalized ? 'text-emerald-400' : 'text-amber-300'">
              {{ isFinalized ? 'Finalisiert' : 'Offen (bearbeitbar)' }}
            </p>
          </div>
        </div>
      </template>

      <template v-if="selectedTab === 'expenses'">
        <h2 class="text-xl font-semibold">Tab 2: Ausgaben</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">Abzugsfaehig brutto</p>
            <p class="text-lg font-semibold mt-1">{{ formatCurrency(deductibleExpensesGross) }}</p>
          </div>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">Abzugsfaehig effektiv</p>
            <p class="text-lg font-semibold mt-1 text-emerald-400">{{ formatCurrency(deductibleExpensesEffective) }}</p>
          </div>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">Privatanteil</p>
            <p class="text-lg font-semibold mt-1 text-amber-300">{{ formatCurrency(privateShareExpenses) }}</p>
          </div>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">Nicht abzugsfaehig</p>
            <p class="text-lg font-semibold mt-1 text-red-300">{{ formatCurrency(nonDeductibleExpenses) }}</p>
          </div>
        </div>

        <div class="overflow-auto">
          <table class="w-full text-sm border-collapse">
            <thead>
              <tr class="bg-neutral-950/60">
                <th class="text-left px-3 py-2 border-b border-neutral-800">Kategorie</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">Brutto</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">Effektiv</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">Privatanteil</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">Nicht abzugsfaehig</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in categoryBreakdown"
                :key="row.category"
                class="border-b border-neutral-800/60"
              >
                <td class="px-3 py-2 text-neutral-200">{{ row.category }}</td>
                <td class="px-3 py-2 text-right">{{ formatCurrency(row.grossDeductible) }}</td>
                <td class="px-3 py-2 text-right text-emerald-400">{{ formatCurrency(row.effectiveDeductible) }}</td>
                <td class="px-3 py-2 text-right text-amber-300">{{ formatCurrency(row.privateShare) }}</td>
                <td class="px-3 py-2 text-right text-red-300">{{ formatCurrency(row.nonDeductible) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-if="selectedTab === 'depreciation'">
        <h2 class="text-xl font-semibold">Tab 3: Abschreibungen</h2>
        <p class="text-sm text-neutral-400">Aktive und verkaufte Anlagen mit Abschreibung fuer {{ activeYear }}</p>

        <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
          <p class="text-sm text-neutral-400">Total Abschreibung {{ activeYear }}</p>
          <p class="text-2xl font-bold mt-1 text-blue-300">{{ formatCurrency(depreciationTotal) }}</p>
        </div>

        <div class="overflow-auto">
          <table class="w-full text-sm border-collapse">
            <thead>
              <tr class="bg-neutral-950/60">
                <th class="text-left px-3 py-2 border-b border-neutral-800">Anlage</th>
                <th class="text-left px-3 py-2 border-b border-neutral-800">Kaufdatum</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">Basis</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">p.a.</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">Bisher</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">Dieses Jahr</th>
                <th class="text-right px-3 py-2 border-b border-neutral-800">Buchwert</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in depreciationRows"
                :key="row.asset.id"
                class="border-b border-neutral-800/60"
              >
                <td class="px-3 py-2">{{ row.asset.name }}</td>
                <td class="px-3 py-2 text-neutral-300">{{ row.asset.purchase_date }}</td>
                <td class="px-3 py-2 text-right">{{ formatCurrency(row.depreciableBase) }}</td>
                <td class="px-3 py-2 text-right">{{ formatCurrency(row.annualDepreciation) }}</td>
                <td class="px-3 py-2 text-right">{{ formatCurrency(row.priorTotal) }}</td>
                <td class="px-3 py-2 text-right text-blue-300">{{ formatCurrency(row.thisYear) }}</td>
                <td class="px-3 py-2 text-right">{{ formatCurrency(row.bookValue) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-if="selectedTab === 'private'">
        <h2 class="text-xl font-semibold">Tab 4: Privatkonto</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">Privateinlagen (explizit)</p>
            <p class="text-lg font-semibold mt-1 text-emerald-400">{{ formatCurrency(privateDepositsExplicit) }}</p>
          </div>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">Privateinlagen (implizit)</p>
            <p class="text-lg font-semibold mt-1 text-emerald-400">{{ formatCurrency(privateDepositsImplicit) }}</p>
          </div>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">Privatentnahmen</p>
            <p class="text-lg font-semibold mt-1 text-red-300">{{ formatCurrency(privateWithdrawals) }}</p>
          </div>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">Netto-Bewegung</p>
            <p class="text-lg font-semibold mt-1" :class="privateNetMovement >= 0 ? 'text-emerald-400' : 'text-red-300'">
              {{ formatCurrency(privateNetMovement) }}
            </p>
          </div>
        </div>
      </template>

      <template v-if="selectedTab === 'networth'">
        <h2 class="text-xl font-semibold">Tab 5: Vermoegenslage per 31.12.{{ activeYear }}</h2>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <label class="space-y-1">
            <span class="text-sm text-neutral-400">Bankguthaben</span>
            <input
              v-model.number="snapshotForm.bank_balance"
              type="number"
              step="0.01"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm disabled:opacity-50"
              :disabled="isFinalized"
            />
          </label>

          <label class="space-y-1">
            <div class="flex items-center justify-between">
              <span class="text-sm text-neutral-400">Kundenguthaben Ende Jahr</span>
              <button
                class="text-xs text-blue-400 hover:text-blue-300"
                :disabled="isFinalized"
                @click="applyComputedReceivables"
              >
                Berechnet uebernehmen ({{ formatCurrency(computedReceivablesCurrent) }})
              </button>
            </div>
            <input
              v-model.number="snapshotForm.receivables_end"
              type="number"
              step="0.01"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm disabled:opacity-50"
              :disabled="isFinalized"
            />
          </label>

          <label class="space-y-1">
            <span class="text-sm text-neutral-400">Lieferantenverbindlichkeiten</span>
            <input
              v-model.number="snapshotForm.supplier_payables"
              type="number"
              step="0.01"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm disabled:opacity-50"
              :disabled="isFinalized"
            />
          </label>

          <label class="space-y-1">
            <span class="text-sm text-neutral-400">Notizen</span>
            <textarea
              v-model="snapshotForm.notes"
              rows="3"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm disabled:opacity-50"
              :disabled="isFinalized"
            ></textarea>
          </label>
        </div>

        <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4 space-y-2">
          <div class="flex items-center justify-between text-sm">
            <span class="text-neutral-400">Aktive Anlagen (Buchwert)</span>
            <span>{{ formatCurrency(assetBookValueActive) }}</span>
          </div>
          <div class="flex items-center justify-between text-sm">
            <span class="text-neutral-400">Geschaeftsvermoegen netto</span>
            <span class="text-lg font-semibold">{{ formatCurrency(businessNetWorth) }}</span>
          </div>
        </div>

        <div class="flex flex-wrap gap-3">
          <button
            class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
            :disabled="savingSnapshot || isFinalized"
            @click="saveSnapshot"
          >
            Snapshot speichern
          </button>

          <button
            class="bg-emerald-700 hover:bg-emerald-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
            :disabled="savingSnapshot || isFinalized"
            @click="finalizeYear"
          >
            Finalisieren
          </button>

          <button
            class="bg-amber-700 hover:bg-amber-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
            :disabled="savingSnapshot || !isFinalized"
            @click="unfinalizeYear"
          >
            Finalisierung aufheben
          </button>
        </div>
      </template>

      <template v-if="selectedTab === 'formular14'">
        <h2 class="text-xl font-semibold">Tab 6: Formular 14 Sektion B</h2>
        <p class="text-sm text-neutral-400">Anzeige in ganzen CHF (gerundet)</p>

        <div v-if="requiresFirstYearSetup" class="rounded-lg border border-red-700/50 bg-red-950/20 p-4 text-red-200 text-sm">
          Formular 14 ist gesperrt, bis ein Vorjahres-Snapshot vorhanden ist.
        </div>

        <div v-else class="space-y-4">
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4 space-y-2">
            <h3 class="font-semibold">Umsatz (Ziffer 1)</h3>
            <div class="flex justify-between text-sm"><span class="text-neutral-400">1c Einnahmen auf Bankkonto</span><span>{{ formatCurrencyWhole(incomeTotal) }}</span></div>
            <div class="flex justify-between text-sm"><span class="text-neutral-400">+ Kundenguthaben Ende {{ activeYear }}</span><span>{{ formatCurrencyWhole(snapshotForm.receivables_end) }}</span></div>
            <div class="flex justify-between text-sm"><span class="text-neutral-400">- Kundenguthaben Anfang {{ activeYear }}</span><span>{{ formatCurrencyWhole(previousReceivablesEnd) }}</span></div>
            <div class="flex justify-between text-base font-semibold border-t border-neutral-800 pt-2"><span>Umsatz</span><span>{{ formatCurrencyWhole(formularUmsatz) }}</span></div>
          </div>

          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4 space-y-2">
            <h3 class="font-semibold">Bruttogewinn (Ziffer 3)</h3>
            <div class="flex justify-between text-sm"><span class="text-neutral-400">Warenaufwand (Ziffer 2)</span><span>{{ formatCurrencyWhole(0) }}</span></div>
            <div class="flex justify-between text-base font-semibold border-t border-neutral-800 pt-2"><span>Bruttogewinn</span><span>{{ formatCurrencyWhole(formularBruttogewinn) }}</span></div>
          </div>

          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4 space-y-2">
            <h3 class="font-semibold">Geschaeftsausgaben (Ziffer 4f)</h3>
            <div class="flex justify-between text-sm"><span class="text-neutral-400">Laufende Ausgaben brutto</span><span>{{ formatCurrencyWhole(deductibleExpensesGross) }}</span></div>
            <div class="flex justify-between text-sm"><span class="text-neutral-400">+ Abschreibungen</span><span>{{ formatCurrencyWhole(depreciationTotal) }}</span></div>
            <div class="flex justify-between text-sm"><span class="text-neutral-400">+/- Lieferantenverbindlichkeiten Differenz</span><span>{{ formatCurrencyWhole(supplierPayablesDiff) }}</span></div>
            <div class="flex justify-between text-sm"><span class="text-neutral-400">davon Privatanteile (Abzug)</span><span class="text-amber-300">{{ formatCurrencyWhole(formularPrivatanteileAbzug) }}</span></div>
            <div class="flex justify-between text-base font-semibold border-t border-neutral-800 pt-2"><span>Verbleibende Geschaeftsunkosten</span><span>{{ formatCurrencyWhole(formularGeschaeftsunkosten) }}</span></div>
          </div>

          <div class="rounded-lg border border-emerald-700/40 bg-emerald-950/20 p-4 flex items-center justify-between">
            <span class="text-lg font-semibold">Gewinn (Ziffer 5)</span>
            <span class="text-xl font-bold text-emerald-300">{{ formatCurrencyWhole(formularGewinn) }}</span>
          </div>

          <div
            v-if="snapshotForm.supplier_payables > 0 || previousSupplierPayables > 0"
            class="rounded-lg border border-blue-700/40 bg-blue-950/20 p-4 text-sm text-blue-200"
          >
            In Ziffer 4f enthalten: Korrektur Lieferantenverbindlichkeiten Ende {{ activeYear }} {{ formatCurrencyWhole(snapshotForm.supplier_payables) }} / Ende {{ previousYearRef }} {{ formatCurrencyWhole(previousSupplierPayables) }} = Differenz {{ formatCurrencyWhole(supplierPayablesDiff) }}.
          </div>
        </div>
      </template>

      <template v-if="selectedTab === 'ahv'">
        <h2 class="text-xl font-semibold">Tab 7: AHV-Kalkulator</h2>
        <p class="text-sm text-neutral-400">Provisorische Schaetzung auf Basis Gewinn aus Tab 6</p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label class="space-y-1">
            <span class="text-sm text-neutral-400">Gewinn (optional ueberschreiben)</span>
            <input
              v-model.number="ahvProfitInput"
              type="number"
              step="1"
              placeholder="Wenn leer: Gewinn aus Tab 6"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-sm text-neutral-400">Verwendeter Gewinn</p>
            <p class="text-lg font-semibold mt-1">{{ formatCurrency(effectiveAhvProfit) }}</p>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">AHV-Beitrag</p>
            <p class="text-lg font-semibold mt-1">{{ formatCurrency(ahvContribution) }}</p>
            <p class="text-xs text-neutral-500 mt-1">Satz: {{ (ahvRate * 100).toFixed(3) }}%</p>
          </div>
          <div class="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
            <p class="text-xs text-neutral-400">FAK Thurgau (1.30%)</p>
            <p class="text-lg font-semibold mt-1">{{ formatCurrency(fakContribution) }}</p>
          </div>
          <div class="rounded-lg border border-emerald-700/40 bg-emerald-950/20 p-4">
            <p class="text-xs text-emerald-200">Total (ohne Verwaltungskosten)</p>
            <p class="text-lg font-bold mt-1 text-emerald-300">{{ formatCurrency(ahvEstimatedTotal) }}</p>
          </div>
        </div>

        <div class="rounded-lg border border-amber-700/40 bg-amber-950/20 p-4 text-sm text-amber-200">
          Provisorisch. Massgebend ist der Bescheid der Ausgleichskasse. Verwaltungskosten liegen je nach Kasse typischerweise bei ca. 3-5% auf dem AHV-Beitrag.
        </div>
      </template>
    </div>
  </div>
</template>

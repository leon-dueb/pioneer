<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { activeYear } from '../../composables/useAppState'
import { useTransactions } from '../../composables/useTransactions'
import { useAssets } from '../../composables/useAssets'
import { useInvoices } from '../../composables/useInvoices'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import type { AssetWithDepreciation, YearEndSnapshot } from '../../../../shared/types'
import { formatDateTime } from '../../lib/formatters'
import Tabs from '../../components/ui/Tabs.vue'
import Badge from '../../components/ui/Badge.vue'
import Button from '../../components/ui/button/Button.vue'
import PageHeader from '../../components/PageHeader.vue'
import IncomeTab from './IncomeTab.vue'
import ExpensesTab from './ExpensesTab.vue'
import type { CategoryBreakdownRow } from './ExpensesTab.vue'
import DepreciationTab from './DepreciationTab.vue'
import PrivateTab from './PrivateTab.vue'
import NetWorthTab from './NetWorthTab.vue'
import type { SnapshotForm } from './NetWorthTab.vue'
import Formular14Tab from './Formular14Tab.vue'
import AHVTab from './AHVTab.vue'

const tabs = [
  { id: 'income', label: '1 Einnahmen' },
  { id: 'expenses', label: '2 Ausgaben' },
  { id: 'depreciation', label: '3 Abschreibungen' },
  { id: 'private', label: '4 Privatkonto' },
  { id: 'networth', label: '5 Vermögenslage' },
  { id: 'formular14', label: '6 Formular 14' },
  { id: 'ahv', label: '7 AHV' },
]

const selectedTab = ref('income')

const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()

const {
  transactions,
  loading: loadingTransactions,
  error: errorTransactions,
  load: loadTransactions
} = useTransactions(activeYear)
const { assets, loading: loadingAssets, error: errorAssets, load: loadAssets } = useAssets()
const { invoices, loading: loadingInvoices, error: errorInvoices, load: loadInvoices } = useInvoices(activeYear)

const previousYearRef = ref(activeYear.value - 1)
const {
  invoices: previousYearInvoices,
  loading: loadingPreviousYearInvoices,
  error: errorPreviousYearInvoices
} = useInvoices(previousYearRef)

const currentSnapshot = ref<YearEndSnapshot | null>(null)
const previousSnapshot = ref<YearEndSnapshot | null>(null)
const loadingSnapshots = ref(false)
const snapshotError = ref<string | null>(null)
const savingSnapshot = ref(false)
const exportingPdf = ref(false)
const exportingExcel = ref(false)

const snapshotForm = ref<SnapshotForm>({
  bank_balance: 0,
  receivables_end: 0,
  supplier_payables: 0,
  notes: ''
})

const round2 = (value: number) => Math.round(value * 100) / 100

const isFinalized = computed(() => Boolean(currentSnapshot.value?.finalized_at))
const loading = computed(
  () =>
    loadingTransactions.value ||
    loadingAssets.value ||
    loadingInvoices.value ||
    loadingPreviousYearInvoices.value ||
    loadingSnapshots.value
)
const loadError = computed(
  () =>
    errorTransactions.value ||
    errorAssets.value ||
    errorInvoices.value ||
    errorPreviousYearInvoices.value ||
    snapshotError.value
)

const incomeTotal = computed(() =>
  round2(transactions.value.filter((tx) => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0))
)

const deductibleExpensesGross = computed(() =>
  round2(
    transactions.value
      .filter((tx) => tx.type === 'expense' && tx.is_deductible === 1)
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
)

const deductibleExpensesEffective = computed(() =>
  round2(
    transactions.value
      .filter((tx) => tx.type === 'expense' && tx.is_deductible === 1)
      .reduce((sum, tx) => sum + tx.amount * (tx.business_use_percent / 100), 0)
  )
)

const privateShareExpenses = computed(() =>
  round2(deductibleExpensesGross.value - deductibleExpensesEffective.value)
)

const nonDeductibleExpenses = computed(() =>
  round2(
    transactions.value
      .filter((tx) => tx.type === 'expense' && tx.is_deductible === 0)
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
)

const categoryBreakdown = computed<CategoryBreakdownRow[]>(() => {
  const rows = new Map<string, CategoryBreakdownRow>()
  for (const tx of transactions.value) {
    if (tx.type !== 'expense') continue
    const key = tx.category_name || 'Ohne Kategorie'
    const row = rows.get(key) || {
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

const depreciationRows = computed<AssetWithDepreciation[]>(() =>
  assets.value
    .filter((asset) => {
      const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
      return purchaseYear <= activeYear.value && (asset.status === 'active' || asset.status === 'sold')
    })
    .sort((a, b) => a.name.localeCompare(b.name))
)

const depreciationTotal = computed(() =>
  round2(depreciationRows.value.reduce((sum, row) => sum + row.this_year_depreciation, 0))
)

const privateDepositsExplicit = computed(() =>
  round2(
    transactions.value
      .filter((tx) => tx.type === 'private_einlage')
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
)

const privateDepositsImplicit = computed(() =>
  round2(
    transactions.value
      .filter(
        (tx) =>
          (tx.type === 'expense' || tx.type === 'capital_expenditure') &&
          tx.account_type === 'private' &&
          tx.is_deductible === 1
      )
      .reduce((sum, tx) => sum + tx.amount * (tx.business_use_percent / 100), 0)
  )
)

const privateWithdrawals = computed(() =>
  round2(
    transactions.value
      .filter((tx) => tx.type === 'private_entnahme')
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
)

const privateNetMovement = computed(() =>
  round2(privateDepositsExplicit.value + privateDepositsImplicit.value - privateWithdrawals.value)
)

const computedReceivablesCurrent = computed(() => {
  const endDate = `${activeYear.value}-12-31`
  return round2(
    invoices.value
      .filter((invoice) => invoice.status === 'sent' && invoice.date <= endDate)
      .reduce((sum, invoice) => sum + invoice.total, 0)
  )
})

const hasPreviousSnapshot = computed(() => Boolean(previousSnapshot.value))
const hasPreviousSentInvoices = computed(() =>
  previousYearInvoices.value.some((invoice) => invoice.status === 'sent')
)
const requiresFirstYearSetup = computed(
  () => !hasPreviousSnapshot.value && !hasPreviousSentInvoices.value
)

const assetBookValueActive = computed(() =>
  round2(
    assets.value
      .filter((asset) => {
        const purchaseYear = Number.parseInt(asset.purchase_date.slice(0, 4), 10)
        return asset.status === 'active' && purchaseYear <= activeYear.value
      })
      .reduce((sum, asset) => sum + asset.book_value, 0)
  )
)

const previousReceivablesEnd = computed(() => previousSnapshot.value?.receivables_end ?? 0)
const currentSupplierPayables = computed(() => snapshotForm.value.supplier_payables || 0)
const previousSupplierPayables = computed(() => previousSnapshot.value?.supplier_payables ?? 0)

const supplierPayablesDiff = computed(() =>
  round2(currentSupplierPayables.value - previousSupplierPayables.value)
)

const formularUmsatz = computed(() =>
  round2(incomeTotal.value + snapshotForm.value.receivables_end - previousReceivablesEnd.value)
)

const formularBruttogewinn = computed(() => formularUmsatz.value)

const formularGeschaeftsausgabenBrutto = computed(() =>
  round2(deductibleExpensesGross.value + depreciationTotal.value + supplierPayablesDiff.value)
)

const formularPrivatanteileAbzug = computed(() => privateShareExpenses.value)

const formularGeschaeftsunkosten = computed(() =>
  round2(formularGeschaeftsausgabenBrutto.value - formularPrivatanteileAbzug.value)
)

const formularGewinn = computed(() =>
  round2(formularBruttogewinn.value - formularGeschaeftsunkosten.value)
)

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
  snapshotError.value = null
  try {
    currentSnapshot.value = await window.api.yearEnd.get(activeYear.value)
    previousSnapshot.value = await window.api.yearEnd.get(previousYearRef.value)
    hydrateSnapshotForm()
  } catch (error) {
    snapshotError.value = error instanceof Error ? error.message : String(error)
  } finally {
    loadingSnapshots.value = false
  }
}

async function reloadAll(): Promise<void> {
  // previousYearInvoices is intentionally NOT reloaded here: useInvoices(previousYearRef) already
  // watches previousYearRef internally and reloads itself whenever it changes. reloadAll() is only
  // ever called right after previousYearRef is updated (see the activeYear watcher below), so an
  // explicit loadPreviousYearInvoices() call here would just duplicate that fetch.
  await Promise.all([
    loadTransactions(),
    loadAssets(),
    loadInvoices(),
    loadSnapshots()
  ])
}

function ensureNumber(value: number, fallback = 0): number {
  if (!Number.isFinite(value)) return fallback
  return value
}

async function saveSnapshot(): Promise<void> {
  if (isFinalized.value) {
    showError(`Jahr ${activeYear.value} ist finalisiert und schreibgeschützt.`)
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
    showSuccess(`Snapshot für ${activeYear.value} gespeichert.`)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Snapshot konnte nicht gespeichert werden.')
  } finally {
    savingSnapshot.value = false
  }
}

async function finalizeYear(): Promise<void> {
  if (requiresFirstYearSetup.value) {
    showError(`Vorjahr ${previousYearRef.value} fehlt. Bitte zuerst ein Vorjahres-Snapshot erstellen.`)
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
    showSuccess(`Jahresabschluss ${activeYear.value} wurde finalisiert.`)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Finalisierung fehlgeschlagen.')
  } finally {
    savingSnapshot.value = false
  }
}

async function unfinalizeYear(): Promise<void> {
  const shouldUnfinalize = await dialog.confirm({
    title: 'Finalisierung aufheben',
    message: `Finalisierung für ${activeYear.value} wirklich aufheben?`,
    confirmText: 'Aufheben',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!shouldUnfinalize) return
  savingSnapshot.value = true
  try {
    const result = await window.api.yearEnd.unfinalize(activeYear.value)
    currentSnapshot.value = result
    showInfo(`Finalisierung für ${activeYear.value} wurde aufgehoben.`)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Entsperren fehlgeschlagen.')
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
    showSuccess(`Vorjahres-Snapshot ${previousYearRef.value} wurde erstellt.`)
  } catch (error) {
    showError(
      error instanceof Error ? error.message : 'Vorjahres-Snapshot konnte nicht erstellt werden.'
    )
  } finally {
    savingSnapshot.value = false
  }
}

async function exportYearEndPdf(): Promise<void> {
  exportingPdf.value = true
  try {
    const result = await window.api.exports.yearEndPdf(activeYear.value)
    showSuccess(`PDF Export erstellt: ${result.file_path}`)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'PDF Export fehlgeschlagen.')
  } finally {
    exportingPdf.value = false
  }
}

async function exportExcel(): Promise<void> {
  exportingExcel.value = true
  try {
    const result = await window.api.exports.excel(activeYear.value)
    showSuccess(`Excel Export erstellt: ${result.file_path}`)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Excel Export fehlgeschlagen.')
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
  <div class="h-full flex flex-col p-6 pb-20 max-w-7xl mx-auto space-y-5">
    <PageHeader
      :title="`Jahresabschluss ${activeYear}`"
      subtitle="Gewinn- und Verlustrechnung — Grundlage für Formular 14 (Steuererklärung Selbständige)."
    >
      <template #actions>
        <Button
          variant="secondary"
          :disabled="exportingPdf || loading"
          :loading="exportingPdf"
          @click="exportYearEndPdf"
        >
          PDF Beilagen exportieren
        </Button>
        <Button
          variant="secondary"
          :disabled="exportingExcel || loading"
          :loading="exportingExcel"
          @click="exportExcel"
        >
          Excel exportieren
        </Button>
        <div class="text-right">
          <Badge :variant="isFinalized ? 'success' : 'warning'">
            {{ isFinalized ? 'Finalisiert' : 'Offen' }}
          </Badge>
          <p v-if="currentSnapshot?.finalized_at" class="text-xs text-text-muted mt-1">
            {{ formatDateTime(currentSnapshot.finalized_at) }}
          </p>
        </div>
      </template>
    </PageHeader>

    <!-- First-year setup banner -->
    <div
      v-if="requiresFirstYearSetup"
      class="rounded-lg border border-danger/30 bg-danger-bg p-4"
    >
      <p class="text-sm font-semibold text-danger mb-1">Vorjahres-Snapshot erforderlich</p>
      <p class="text-sm text-danger/80 mb-3">
        Für {{ previousYearRef }} existiert kein Snapshot und keine offenen Rechnungen. Damit Tab 6 korrekt
        berechnet werden kann, muss zuerst ein Vorjahres-Snapshot angelegt werden.
      </p>
      <Button
        variant="danger"
        size="sm"
        :disabled="savingSnapshot"
        @click="createPreviousYearSnapshot"
      >
        Vorjahres-Snapshot {{ previousYearRef }} erstellen
      </Button>
    </div>

    <!-- Tab bar -->
    <Tabs v-model="selectedTab" :tabs="tabs" />

    <!-- Load error -->
    <div v-if="loadError" class="rounded-lg border border-danger/40 bg-danger-bg p-5">
      <h2 class="text-sm font-semibold text-danger mb-1">Jahresabschluss-Daten konnten nicht geladen werden</h2>
      <p class="text-xs text-danger/70 mb-4 break-all">{{ loadError }}</p>
      <Button variant="secondary" size="sm" @click="reloadAll">Erneut laden</Button>
    </div>

    <!-- Loading -->
    <div v-else-if="loading" class="space-y-4" aria-label="Jahresabschluss wird geladen">
      <div class="rounded-lg border border-border p-5 space-y-3">
        <div class="h-5 w-56 bg-bg-hover rounded animate-pulse" />
        <div class="h-4 w-full bg-bg-hover rounded animate-pulse" />
        <div class="h-4 w-2/3 bg-bg-hover rounded animate-pulse" />
      </div>
      <div class="rounded-lg border border-border p-5">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div v-for="idx in 6" :key="`ye-skeleton-${idx}`" class="h-20 bg-bg-hover rounded animate-pulse" />
        </div>
      </div>
    </div>

    <!-- Tab content -->
    <div v-else>
      <IncomeTab
        v-if="selectedTab === 'income'"
        :income-total="incomeTotal"
        :is-finalized="isFinalized"
        :active-year="activeYear"
      />

      <ExpensesTab
        v-else-if="selectedTab === 'expenses'"
        :deductible-expenses-gross="deductibleExpensesGross"
        :deductible-expenses-effective="deductibleExpensesEffective"
        :private-share-expenses="privateShareExpenses"
        :non-deductible-expenses="nonDeductibleExpenses"
        :category-breakdown="categoryBreakdown"
      />

      <DepreciationTab
        v-else-if="selectedTab === 'depreciation'"
        :depreciation-rows="depreciationRows"
        :depreciation-total="depreciationTotal"
        :active-year="activeYear"
      />

      <PrivateTab
        v-else-if="selectedTab === 'private'"
        :private-deposits-explicit="privateDepositsExplicit"
        :private-deposits-implicit="privateDepositsImplicit"
        :private-withdrawals="privateWithdrawals"
        :private-net-movement="privateNetMovement"
      />

      <NetWorthTab
        v-else-if="selectedTab === 'networth'"
        v-model="snapshotForm"
        :is-finalized="isFinalized"
        :asset-book-value-active="assetBookValueActive"
        :computed-receivables-current="computedReceivablesCurrent"
        :saving="savingSnapshot"
        :active-year="activeYear"
        @save="saveSnapshot"
        @finalize="finalizeYear"
        @unfinalize="unfinalizeYear"
      />

      <Formular14Tab
        v-else-if="selectedTab === 'formular14'"
        :requires-first-year-setup="requiresFirstYearSetup"
        :income-total="incomeTotal"
        :receivables-end="snapshotForm.receivables_end"
        :previous-receivables-end="previousReceivablesEnd"
        :formular-umsatz="formularUmsatz"
        :formular-bruttogewinn="formularBruttogewinn"
        :deductible-expenses-gross="deductibleExpensesGross"
        :depreciation-total="depreciationTotal"
        :supplier-payables-diff="supplierPayablesDiff"
        :formular-privatanteile-abzug="formularPrivatanteileAbzug"
        :formular-geschaeftsunkosten="formularGeschaeftsunkosten"
        :formular-gewinn="formularGewinn"
        :active-year="activeYear"
        :previous-year-ref="previousYearRef"
        :current-supplier-payables="currentSupplierPayables"
        :previous-supplier-payables="previousSupplierPayables"
      />

      <AHVTab
        v-else-if="selectedTab === 'ahv'"
        :formular-gewinn="formularGewinn"
      />
    </div>
  </div>
</template>

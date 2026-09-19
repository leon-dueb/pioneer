<script setup lang="ts">
// Task 11 (Pioneer refinement): year-end restructured from a flat 7-tab
// layout into the design spec's Prüfen → Zusammenfassung → Exportieren
// flow, built around the shared `YearEndReport` (buildYearEndReport, Task 7,
// src/main/services/reports.ts) instead of recomputing Formular 14 totals
// independently in this component — the whole point of Task 7's shared
// calculation service is that this screen, the PDF and the Excel export
// agree on every figure for the same underlying data.
//
// What still comes from raw data (transactions/assets/invoices), and why
// that's not a "duplicate calculation": per-category expense breakdown,
// per-asset depreciation rows, and the private-deposit/withdrawal
// sub-figures have NO equivalent field in `YearEndReport` — the report only
// exposes their sums (`expenseCents`, `assetCents`, `privateCents` /
// `rows`). Showing that supplementary detail still requires the raw
// composables; every HEADLINE total shown here (income, expenses,
// depreciation, private net movement, all six Formular-14 rows, net worth)
// comes from the report, never recomputed. See the Task 11 report for the
// exact `YearEndReport` fields this surfaced as missing (activeAssetsBookValue,
// non-deductible expense total, private sub-figures) — those stay
// raw-data-sourced with an honest label, not silently dropped.
import { computed, onMounted, ref, watch } from 'vue'
import { activeYear } from '../../composables/useAppState'
import { useTransactions } from '../../composables/useTransactions'
import { useAssets } from '../../composables/useAssets'
import { useInvoices } from '../../composables/useInvoices'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { useYearEndReport, centsToChf, resolveYearEndStatus } from '../../composables/useReports'
import type { AssetWithDepreciation, YearEndSnapshot } from '../../../../shared/types'
import { formatDateTime } from '../../lib/formatters'
import Tabs from '../../components/ui/Tabs.vue'
import Badge from '../../components/ui/Badge.vue'
import Button from '../../components/ui/button/Button.vue'
import PageShell from '../../components/ui/PageShell.vue'
import IncomeTab from './IncomeTab.vue'
import ExpensesTab from './ExpensesTab.vue'
import type { CategoryBreakdownRow } from './ExpensesTab.vue'
import DepreciationTab from './DepreciationTab.vue'
import PrivateTab from './PrivateTab.vue'
import NetWorthTab from './NetWorthTab.vue'
import type { SnapshotForm } from './NetWorthTab.vue'
import Formular14Tab from './Formular14Tab.vue'
import AHVTab from './AHVTab.vue'

type Step = 'pruefen' | 'zusammenfassung' | 'exportieren'
const steps: { id: Step; label: string }[] = [
  { id: 'pruefen', label: '1 Prüfen' },
  { id: 'zusammenfassung', label: '2 Zusammenfassung' },
  { id: 'exportieren', label: '3 Exportieren' }
]
const currentStep = ref<Step>('pruefen')

const reviewSubTabs = [
  { id: 'income', label: 'Einnahmen' },
  { id: 'expenses', label: 'Ausgaben' },
  { id: 'depreciation', label: 'Abschreibungen' },
  { id: 'private', label: 'Privatkonto' }
]
const reviewSubTab = ref('income')

const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()

const {
  report,
  loading: loadingReport,
  error: errorReport,
  load: loadReport
} = useYearEndReport(activeYear)

// Raw-data composables kept only for supplementary, non-headline detail (see file header).
const {
  transactions,
  loading: loadingTransactions,
  error: errorTransactions,
  load: loadTransactions
} = useTransactions(activeYear)
const { assets, loading: loadingAssets, error: errorAssets, load: loadAssets } = useAssets()
const {
  invoices,
  loading: loadingInvoices,
  error: errorInvoices,
  load: loadInvoices
} = useInvoices(activeYear)

const previousYearRef = ref(activeYear.value - 1)
// Only used for the first-year-setup gate below (does a previous-year snapshot need creating
// before Formular 14 can compute a meaningful Umsatz?) — not a source for any headline total.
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

// ─── Status (Task 11: distinguishes a real frozen report from a legacy
// finalised snapshot with no report payload — see resolveYearEndStatus's
// doc comment in useReports.ts) ────────────────────────────────────
const yearEndStatus = computed(() =>
  resolveYearEndStatus({
    snapshotFinalizedAt: currentSnapshot.value?.finalized_at ?? null,
    reportFinalisedAt: report.value?.finalisedAt ?? null
  })
)
const isFinalized = computed(() => yearEndStatus.value !== 'open')
const isLegacy = computed(() => yearEndStatus.value === 'legacy')

const loading = computed(
  () =>
    loadingReport.value ||
    loadingTransactions.value ||
    loadingAssets.value ||
    loadingInvoices.value ||
    loadingPreviousYearInvoices.value ||
    loadingSnapshots.value
)
const loadError = computed(
  () =>
    errorReport.value ||
    errorTransactions.value ||
    errorAssets.value ||
    errorInvoices.value ||
    errorPreviousYearInvoices.value ||
    snapshotError.value
)

// ─── Report-derived headline figures (never recomputed independently) ──
const rowChf = (id: string): number => {
  const row = report.value?.rows.find((r) => r.id === id)
  return row ? centsToChf(row.amountCents) : 0
}

const incomeTotal = computed(() => (report.value ? centsToChf(report.value.incomeCents) : 0))
const deductibleExpensesGross = computed(() =>
  report.value ? centsToChf(report.value.expenseCents) : 0
)
const privateShareExpenses = computed(() => rowChf('privatanteil-abzug'))
// Derived purely from two report fields (gross − private share) — not an independent recomputation
// from raw transactions.
const deductibleExpensesEffective = computed(() =>
  round2(deductibleExpensesGross.value - privateShareExpenses.value)
)
const depreciationTotal = computed(() => (report.value ? centsToChf(report.value.assetCents) : 0))
const privateNetMovement = computed(() =>
  report.value ? centsToChf(report.value.privateCents) : 0
)
const receivablesEndFromReport = computed(() =>
  report.value ? centsToChf(report.value.receivablesEndCents ?? 0) : 0
)
const supplierPayablesFromReport = computed(() =>
  report.value ? centsToChf(report.value.supplierPayablesCents) : 0
)
const bankBalanceFromReport = computed(() =>
  report.value ? centsToChf(report.value.bankBalanceCents) : 0
)
const formularUmsatz = computed(() => rowChf('umsatz'))
const formularBruttogewinn = formularUmsatz // identical by definition — see reports.ts's toReportLines
const formularGeschaeftsunkosten = computed(() => rowChf('geschaeftsunkosten'))
const formularGewinn = computed(() => rowChf('gewinn'))
const supplierPayablesDiff = computed(() => rowChf('lieferantenverbindlichkeiten-diff'))
const netWorth = computed(() => rowChf('net-worth'))

// ─── Supplementary detail — NOT in YearEndReport's contract; kept
// raw-data-sourced and honestly labelled, per the file header comment. ──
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
      return (
        purchaseYear <= activeYear.value && (asset.status === 'active' || asset.status === 'sold')
      )
    })
    .sort((a, b) => a.name.localeCompare(b.name))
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

// Not in YearEndReport (see file header) — active assets' book value, used only as informational
// net-worth context and as the pre-fill in the closing-balance form below.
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

// Suggested (not authoritative) receivables-end figure offered as a one-click fill in the manual
// closing-balance form — sourced from open invoices, same as before Task 11.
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
const previousReceivablesEnd = computed(() => previousSnapshot.value?.receivables_end ?? 0)
const previousSupplierPayablesFromSnapshot = computed(
  () => previousSnapshot.value?.supplier_payables ?? 0
)
const requiresFirstYearSetup = computed(
  () => !hasPreviousSnapshot.value && !hasPreviousSentInvoices.value
)

function hydrateSnapshotForm(): void {
  snapshotForm.value = {
    bank_balance: currentSnapshot.value?.bank_balance ?? bankBalanceFromReport.value,
    receivables_end:
      currentSnapshot.value?.receivables_end ??
      receivablesEndFromReport.value ??
      computedReceivablesCurrent.value,
    supplier_payables: currentSnapshot.value?.supplier_payables ?? supplierPayablesFromReport.value,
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
  await Promise.all([
    loadReport(),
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
    await loadReport()
    showSuccess(`Snapshot für ${activeYear.value} gespeichert.`)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Snapshot konnte nicht gespeichert werden.')
  } finally {
    savingSnapshot.value = false
  }
}

async function finalizeYear(): Promise<void> {
  if (requiresFirstYearSetup.value) {
    showError(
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
    await loadReport()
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
    variant: 'danger'
  })
  if (!shouldUnfinalize) return
  savingSnapshot.value = true
  try {
    const result = await window.api.yearEnd.unfinalize(activeYear.value)
    currentSnapshot.value = result
    await loadReport()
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
    await loadReport()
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
  currentStep.value = 'pruefen'
  reviewSubTab.value = 'income'
})
</script>

<template>
  <PageShell
    :title="`Jahresabschluss ${activeYear}`"
    subtitle="Prüfen → Zusammenfassung → Exportieren — Grundlage für Formular 14 (Steuererklärung Selbständige)."
  >
    <template #actions>
      <div class="text-right">
        <Badge :variant="isFinalized ? (isLegacy ? 'warning' : 'success') : 'warning'">
          <template v-if="isLegacy">Alter Abschluss</template>
          <template v-else-if="isFinalized">Finalisiert</template>
          <template v-else>Offen</template>
        </Badge>
        <p v-if="currentSnapshot?.finalized_at" class="text-xs text-text-muted mt-1">
          {{ formatDateTime(currentSnapshot.finalized_at) }}
        </p>
      </div>
    </template>

    <div class="space-y-5 pb-16">
      <!-- First-year setup banner -->
      <div
        v-if="requiresFirstYearSetup"
        class="rounded-lg border border-danger/30 bg-danger-bg p-4"
      >
        <p class="text-sm font-semibold text-danger mb-1">Vorjahres-Snapshot erforderlich</p>
        <p class="text-sm text-danger/80 mb-3">
          Für {{ previousYearRef }} existiert kein Snapshot. Damit Umsatz/Vermögenslage korrekt
          berechnet werden können, muss zuerst ein Vorjahres-Snapshot angelegt werden.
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

      <!-- Legacy banner -->
      <div v-if="isLegacy" class="rounded-lg border border-warning/30 bg-warning-bg p-4">
        <p class="text-sm font-semibold text-warning mb-1">
          Alter Abschluss – nicht vollständig eingefroren
        </p>
        <p class="text-sm text-warning/90">
          Dieses Jahr wurde vor der Einführung des vollständigen, reproduzierbaren
          Jahresabschluss-Berichts finalisiert. Die unten gezeigten Zahlen sind eine aktuelle
          Live-Berechnung, nicht der ursprünglich eingereichte Bericht. Prüfe die Zahlen und
          finalisiere erneut, um einen vollständigen, versionierten Bericht zu erzeugen.
        </p>
      </div>

      <!-- Step bar -->
      <Tabs v-model="currentStep" :tabs="steps" />

      <!-- Load error -->
      <div v-if="loadError" class="rounded-lg border border-danger/40 bg-danger-bg p-5">
        <h2 class="text-sm font-semibold text-danger mb-1">
          Jahresabschluss-Daten konnten nicht geladen werden
        </h2>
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
      </div>

      <!-- ── Step 1: Prüfen ─────────────────────────────────────────── -->
      <div v-else-if="currentStep === 'pruefen'" class="space-y-5">
        <div
          v-if="report && report.warnings.length > 0"
          class="rounded-lg border border-warning/30 bg-warning-bg p-4 space-y-1"
        >
          <p class="text-sm font-semibold text-warning">Hinweise zur Vollständigkeit</p>
          <ul class="list-disc list-inside text-sm text-warning/90">
            <li v-for="(warning, idx) in report.warnings" :key="idx">{{ warning }}</li>
          </ul>
        </div>
        <div
          v-else
          class="rounded-lg border border-success/30 bg-success-bg p-4 text-sm text-success"
        >
          Keine offenen Vollständigkeits-Hinweise.
        </div>

        <Tabs v-model="reviewSubTab" :tabs="reviewSubTabs" />

        <IncomeTab
          v-if="reviewSubTab === 'income'"
          :income-total="incomeTotal"
          :is-finalized="isFinalized"
          :active-year="activeYear"
        />
        <ExpensesTab
          v-else-if="reviewSubTab === 'expenses'"
          :deductible-expenses-gross="deductibleExpensesGross"
          :deductible-expenses-effective="deductibleExpensesEffective"
          :private-share-expenses="privateShareExpenses"
          :non-deductible-expenses="nonDeductibleExpenses"
          :category-breakdown="categoryBreakdown"
        />
        <DepreciationTab
          v-else-if="reviewSubTab === 'depreciation'"
          :depreciation-rows="depreciationRows"
          :depreciation-total="depreciationTotal"
          :active-year="activeYear"
        />
        <PrivateTab
          v-else-if="reviewSubTab === 'private'"
          :private-deposits-explicit="privateDepositsExplicit"
          :private-deposits-implicit="privateDepositsImplicit"
          :private-withdrawals="privateWithdrawals"
          :private-net-movement="privateNetMovement"
        />
      </div>

      <!-- ── Step 2: Zusammenfassung ────────────────────────────────── -->
      <div v-else-if="currentStep === 'zusammenfassung'" class="space-y-5">
        <NetWorthTab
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
          :requires-first-year-setup="requiresFirstYearSetup"
          :income-total="incomeTotal"
          :receivables-end="snapshotForm.receivables_end"
          :previous-receivables-end="previousReceivablesEnd"
          :formular-umsatz="formularUmsatz"
          :formular-bruttogewinn="formularBruttogewinn"
          :deductible-expenses-gross="deductibleExpensesGross"
          :depreciation-total="depreciationTotal"
          :supplier-payables-diff="supplierPayablesDiff"
          :formular-privatanteile-abzug="privateShareExpenses"
          :formular-geschaeftsunkosten="formularGeschaeftsunkosten"
          :formular-gewinn="formularGewinn"
          :active-year="activeYear"
          :previous-year-ref="previousYearRef"
          :current-supplier-payables="supplierPayablesFromReport"
          :previous-supplier-payables="previousSupplierPayablesFromSnapshot"
        />

        <!-- Deliberately labelled differently from NetWorthTab's own "Geschäftsvermögen netto" —
             that one is a LIVE preview of the currently-edited (not yet saved) form above; this
             is the report's own figure for the last SAVED closing balances, so the two can
             legitimately differ while editing. Same label on both would look like a contradiction
             (found and fixed during this task's own route/nav audit). -->
        <div
          class="bg-bg-surface border border-border rounded-lg p-4 flex items-center justify-between"
        >
          <span class="text-sm text-text-secondary"
            >Vermögenslage (letzter gespeicherter Stand)</span
          >
          <span class="text-lg font-semibold font-mono tabular-nums text-text-primary">{{
            netWorth.toLocaleString('de-CH', { style: 'currency', currency: 'CHF' })
          }}</span>
        </div>

        <AHVTab
          v-if="report"
          :ahv="report.secondaryEstimates.ahv"
          :fak="report.secondaryEstimates.fak"
        />
      </div>

      <!-- ── Step 3: Exportieren ────────────────────────────────────── -->
      <div v-else class="space-y-5">
        <div class="bg-bg-surface border border-border rounded-lg p-5 space-y-4">
          <div>
            <h2 class="text-base font-semibold text-text-primary">Export</h2>
            <p class="text-sm text-text-secondary mt-0.5">
              PDF-Beilagen und Excel-Export für {{ activeYear }}.
              <template v-if="isFinalized && !isLegacy">
                Basiert auf dem finalisierten, versionierten Bericht vom
                {{ formatDateTime(currentSnapshot?.finalized_at ?? null) }}.
              </template>
              <template v-else>
                Basiert auf den aktuellen, noch nicht finalisierten Zahlen — Export kann sich
                ändern, bis das Jahr finalisiert wird.
              </template>
            </p>
          </div>

          <div class="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              :disabled="exportingPdf"
              :loading="exportingPdf"
              @click="exportYearEndPdf"
            >
              PDF Beilagen exportieren
            </Button>
            <Button
              variant="secondary"
              :disabled="exportingExcel"
              :loading="exportingExcel"
              @click="exportExcel"
            >
              Excel exportieren
            </Button>
          </div>

          <p class="text-xs text-text-muted">
            Hinweis: Die Export-Dateien werden bei jedem Export neu aus den aktuellen Buchungsdaten
            berechnet — sie lesen nicht direkt aus dem oben gezeigten, eingefrorenen Bericht. Für
            ein finalisiertes Jahr sollten beide Werte übereinstimmen, solange keine nachträglichen
            Änderungen an abgeschlossenen Jahren erfolgt sind (durch die Perioden-Sperre ohnehin
            blockiert).
          </p>
        </div>
      </div>
    </div>
  </PageShell>
</template>

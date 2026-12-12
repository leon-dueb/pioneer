<script setup lang="ts">
// Year-end closing as a trail: Prüfen → Abschlusswerte → Finalisieren → Exportieren.
// Every headline figure comes from the shared YearEndReport (src/main/services/reports.ts), so this
// screen, the PDF and the Excel export agree. The raw transactions, assets and invoices only feed
// detail the report has no field for: the per-category and per-asset breakdowns, the private
// sub-figures, the assets' year-end book value and the suggested receivables.
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { PhArrowRight, PhCheckCircle, PhWarningCircle } from '@phosphor-icons/vue'
import { activeYear } from '../../composables/useAppState'
import { useTransactions } from '../../composables/useTransactions'
import { useAssets } from '../../composables/useAssets'
import { assetsBookValueAtYearEnd } from '../../../../shared/depreciation'
import { errorMessage } from '../../lib/error-message'
import { useInvoices } from '../../composables/useInvoices'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { useYearEndReport, centsToChf, resolveYearEndStatus } from '../../composables/useReports'
import type { AssetWithDepreciation, YearEndSnapshot } from '../../../../shared/types'
import { formatAmount, formatDateTime } from '../../lib/formatters'
import Tabs from '../../components/ui/Tabs.vue'
import StatusPill from '../../components/ui/StatusPill.vue'
import Button from '../../components/ui/Button.vue'
import PageShell from '../../components/ui/PageShell.vue'
import Trail from '../../components/ui/Trail.vue'
import ExpensesTab from './ExpensesTab.vue'
import type { CategoryBreakdownRow } from './ExpensesTab.vue'
import DepreciationTab from './DepreciationTab.vue'
import PrivateTab from './PrivateTab.vue'
import NetWorthTab from './NetWorthTab.vue'
import type { SnapshotForm } from './NetWorthTab.vue'
import Formular14Tab from './Formular14Tab.vue'
import AHVTab from './AHVTab.vue'
import FigureRow from './FigureRow.vue'

type Stop = 'pruefen' | 'abschlusswerte' | 'finalisieren' | 'exportieren'
const stops: { id: Stop; label: string }[] = [
  { id: 'pruefen', label: 'Prüfen' },
  { id: 'abschlusswerte', label: 'Abschlusswerte' },
  { id: 'finalisieren', label: 'Finalisieren' },
  { id: 'exportieren', label: 'Exportieren' }
]
const step = ref<Stop>('pruefen')
const furthestVisited = ref(0)
watch(step, (id) => {
  furthestVisited.value = Math.max(
    furthestVisited.value,
    stops.findIndex((stop) => stop.id === id)
  )
})

const figureTabs = [
  { id: 'formular14', label: 'Formular 14' },
  { id: 'expenses', label: 'Ausgaben' },
  { id: 'depreciation', label: 'Abschreibungen' },
  { id: 'private', label: 'Privatkonto' },
  { id: 'networth', label: 'Vermögenslage' },
  { id: 'ahv', label: 'AHV und FAK' }
]
const figureTab = ref('formular14')

const { showSuccess, showError, showInfo, showMilestone } = useFeedback()
const dialog = useDialog()

const {
  report,
  loading: loadingReport,
  error: errorReport,
  load: loadReport
} = useYearEndReport(activeYear)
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
// Only for the first-year gate: without a previous-year snapshot or sent invoices, Formular 14
// has no opening receivables to work from.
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

// ─── Headline figures, straight from the report ────────────────────────
const rowChf = (id: string): number => {
  const row = report.value?.rows.find((r) => r.id === id)
  return row ? centsToChf(row.amountCents) : 0
}

const incomeTotal = computed(() => (report.value ? centsToChf(report.value.incomeCents) : 0))
const deductibleExpensesGross = computed(() =>
  report.value ? centsToChf(report.value.expenseCents) : 0
)
const privateShareExpenses = computed(() => rowChf('privatanteil-abzug'))
const deductibleExpensesEffective = computed(() =>
  round2(deductibleExpensesGross.value - privateShareExpenses.value)
)
const depreciationTotal = computed(() => (report.value ? centsToChf(report.value.assetCents) : 0))
const disposedAssetsBookValue = computed(() => rowChf('restbuchwert-abgang'))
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
// Bruttogewinn equals Umsatz while Warenaufwand is always 0 (see toReportLines in reports.ts).
const formularBruttogewinn = formularUmsatz
const formularGeschaeftsunkosten = computed(() => rowChf('geschaeftsunkosten'))
const formularGewinn = computed(() => rowChf('gewinn'))
const supplierPayablesDiff = computed(() => rowChf('lieferantenverbindlichkeiten-diff'))
const netWorth = computed(() => rowChf('net-worth'))

// ─── Detail the report has no field for ────────────────────────────────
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

// The assets on the books at 31.12. of the active year, at that year's book value (the same rule
// as the report's net worth): an asset sold in a later year still counts here.
const assetBookValueActive = computed(() =>
  assetsBookValueAtYearEnd(assets.value, activeYear.value)
)

// Offered as a one-click fill for the receivables field, not used as a figure.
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

// ─── Prüfen ────────────────────────────────────────────────────────────
type Check = {
  id: string
  title: string
  detail?: string
  /** Where the records behind the check can be fixed. */
  link?: { to: RouteLocationRaw; label: string }
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

// One record opens directly, several open the list. Only deep links the target views read:
// Invoices.vue's ?select= and the expense editor route.
function invoiceLink(ids: number[]): Check['link'] {
  return ids.length === 1
    ? {
        to: { path: '/invoices', query: { select: `invoice-${ids[0]}` } },
        label: 'Rechnung öffnen'
      }
    : { to: '/invoices', label: 'Rechnungen öffnen' }
}

function expenseLink(ids: number[]): Check['link'] {
  return ids.length === 1
    ? { to: `/expenses/${ids[0]}/edit`, label: 'Ausgabe öffnen' }
    : { to: '/expenses', label: 'Ausgaben öffnen' }
}

const checks = computed<Check[]>(() => {
  const year = activeYear.value
  const list: Check[] = []
  if (requiresFirstYearSetup.value) {
    list.push({
      id: 'previous-year',
      title: `Für ${previousYearRef.value} fehlt der Vorjahres-Snapshot.`,
      detail:
        'Ohne ihn rechnen Umsatz und Vermögenslage mit 0 als Anfangsbestand, und das Jahr lässt sich nicht abschliessen.'
    })
  }
  // The report raises the same missing-snapshot warning; the check above already covers it.
  const warnings = (report.value?.warnings ?? []).filter(
    (warning) => !(requiresFirstYearSetup.value && warning.startsWith('Kein Vorjahres-Snapshot'))
  )
  warnings.forEach((warning, index) => list.push({ id: `report-${index}`, title: warning }))

  const sent = invoices.value.filter((invoice) => invoice.status === 'sent')
  if (sent.length > 0) {
    const total = sent.reduce((sum, invoice) => sum + invoice.total, 0)
    list.push({
      id: 'invoices-open',
      title: `${sent.length} ${plural(sent.length, 'Rechnung', 'Rechnungen')} aus ${year} ${plural(sent.length, 'ist', 'sind')} noch nicht bezahlt.`,
      detail: `Sie zählen per 31.12. als Kundenguthaben (CHF ${formatAmount(total)}). Erfasse Zahlungen, die schon eingegangen sind.`,
      link: invoiceLink(sent.map((invoice) => invoice.id))
    })
  }

  const drafts = invoices.value.filter((invoice) => invoice.status === 'draft')
  if (drafts.length > 0) {
    list.push({
      id: 'invoices-draft',
      title: `${drafts.length} ${plural(drafts.length, 'Rechnungsentwurf', 'Rechnungsentwürfe')} aus ${year}.`,
      detail: 'Entwürfe zählen nicht zum Umsatz. Verschick sie oder lösch sie.',
      link: invoiceLink(drafts.map((invoice) => invoice.id))
    })
  }

  const expenses = transactions.value.filter(
    (tx) => tx.type === 'expense' || tx.type === 'capital_expenditure'
  )

  const unpaid = expenses.filter((tx) => tx.payment_status !== null && tx.payment_status !== 'paid')
  if (unpaid.length > 0) {
    list.push({
      id: 'expenses-unpaid',
      title: `${unpaid.length} ${plural(unpaid.length, 'Ausgabe', 'Ausgaben')} aus ${year} ${plural(unpaid.length, 'ist', 'sind')} noch nicht bezahlt.`,
      detail:
        'Erfasse die Zahlung, oder trag den offenen Betrag unter Vermögenslage als Lieferantenverbindlichkeit ein.',
      link: expenseLink(unpaid.map((tx) => tx.id))
    })
  }

  const uncategorised = expenses.filter((tx) => tx.type === 'expense' && !tx.category_name)
  if (uncategorised.length > 0) {
    list.push({
      id: 'expenses-category',
      title: `${uncategorised.length} ${plural(uncategorised.length, 'Ausgabe hat', 'Ausgaben haben')} keine Kategorie.`,
      detail: 'Ordne sie zu, damit die Aufstellung nach Kategorien stimmt.',
      link: expenseLink(uncategorised.map((tx) => tx.id))
    })
  }

  const withoutReceipt = expenses.filter((tx) => !tx.file_path)
  if (withoutReceipt.length > 0) {
    list.push({
      id: 'expenses-receipt',
      title: `${withoutReceipt.length} ${plural(withoutReceipt.length, 'Ausgabe hat', 'Ausgaben haben')} keinen Beleg.`,
      detail: 'Die Steuerverwaltung kann zu jeder Ausgabe einen Beleg verlangen.',
      link: expenseLink(withoutReceipt.map((tx) => tx.id))
    })
  }

  return list
})

// ─── Snapshot form ─────────────────────────────────────────────────────
function hydrateSnapshotForm(): void {
  snapshotForm.value = {
    bank_balance: currentSnapshot.value?.bank_balance ?? bankBalanceFromReport.value,
    receivables_end: currentSnapshot.value?.receivables_end ?? receivablesEndFromReport.value,
    supplier_payables: currentSnapshot.value?.supplier_payables ?? supplierPayablesFromReport.value,
    notes: currentSnapshot.value?.notes ?? ''
  }
}

const snapshotDirty = computed(() => {
  const saved = currentSnapshot.value
  const form = snapshotForm.value
  if (!saved) return true
  return (
    saved.bank_balance !== form.bank_balance ||
    saved.receivables_end !== form.receivables_end ||
    saved.supplier_payables !== form.supplier_payables ||
    (saved.notes ?? '') !== form.notes
  )
})

async function loadSnapshots(): Promise<void> {
  loadingSnapshots.value = true
  snapshotError.value = null
  try {
    currentSnapshot.value = await window.api.yearEnd.get(activeYear.value)
    previousSnapshot.value = await window.api.yearEnd.get(previousYearRef.value)
    hydrateSnapshotForm()
  } catch (error) {
    snapshotError.value = errorMessage(error)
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

// NetWorthTab only ever writes finite numbers into the form.
function snapshotPayload(): {
  bank_balance: number
  receivables_end: number
  supplier_payables: number
  notes: string | null
} {
  const { bank_balance, receivables_end, supplier_payables, notes } = snapshotForm.value
  return { bank_balance, receivables_end, supplier_payables, notes: notes.trim() || null }
}

async function saveSnapshot(): Promise<boolean> {
  if (isFinalized.value) {
    showError(
      `Das Jahr ${activeYear.value} ist abgeschlossen. Heb den Abschluss auf, um es zu ändern.`
    )
    return false
  }
  savingSnapshot.value = true
  try {
    currentSnapshot.value = await window.api.yearEnd.upsert(activeYear.value, snapshotPayload())
    await loadReport()
    showSuccess('Abschlusswerte gespeichert.')
    return true
  } catch (error) {
    showError(errorMessage(error, 'Abschlusswerte konnten nicht gespeichert werden.'))
    return false
  } finally {
    savingSnapshot.value = false
  }
}

async function finalizeYear(): Promise<void> {
  if (requiresFirstYearSetup.value) {
    showError(`Für ${previousYearRef.value} fehlt der Vorjahres-Snapshot. Leg ihn unter Prüfen an.`)
    return
  }
  // What the copy promises is what the main process enforces: the period guards
  // (assertYearOpen, isYearClosed) and unfinalizeYearEndReport, which keeps the old report.
  const confirmed = await dialog.confirm({
    title: `Jahr ${activeYear.value} abschliessen?`,
    message: `Die Zahlen werden eingefroren. Rechnungen, Ausgaben, Zahlungen und Anlagenverkäufe aus ${activeYear.value} lassen sich danach nicht mehr ändern, löschen oder wiederherstellen, und die Abschlusswerte sind schreibgeschützt. Du kannst den Abschluss später aufheben; der eingefrorene Bericht bleibt dann als ältere Version erhalten.`,
    confirmText: 'Jahr abschliessen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!confirmed) return
  savingSnapshot.value = true
  try {
    await window.api.yearEnd.upsert(activeYear.value, snapshotPayload())
    currentSnapshot.value = await window.api.yearEnd.finalize(activeYear.value)
    await loadReport()
    showMilestone(`Jahresabschluss ${activeYear.value} erledigt. Gipfel erreicht.`)
    step.value = 'exportieren'
  } catch (error) {
    showError(errorMessage(error, 'Das Jahr konnte nicht abgeschlossen werden.'))
  } finally {
    savingSnapshot.value = false
  }
}

async function unfinalizeYear(): Promise<void> {
  const confirmed = await dialog.confirm({
    title: 'Abschluss aufheben?',
    message: `Das Jahr ${activeYear.value} wird wieder bearbeitbar. Der bisherige Bericht bleibt als ältere Version gespeichert.`,
    confirmText: 'Abschluss aufheben',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!confirmed) return
  savingSnapshot.value = true
  try {
    currentSnapshot.value = await window.api.yearEnd.unfinalize(activeYear.value)
    await loadReport()
    showInfo(`Das Jahr ${activeYear.value} ist wieder offen.`)
  } catch (error) {
    showError(errorMessage(error, 'Der Abschluss konnte nicht aufgehoben werden.'))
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
    showSuccess(`Vorjahres-Snapshot ${previousYearRef.value} angelegt.`)
  } catch (error) {
    showError(errorMessage(error, 'Der Vorjahres-Snapshot konnte nicht angelegt werden.'))
  } finally {
    savingSnapshot.value = false
  }
}

async function exportYearEndPdf(): Promise<void> {
  exportingPdf.value = true
  try {
    const result = await window.api.exports.yearEndPdf(activeYear.value)
    showSuccess(`PDF-Beilagen gespeichert: ${result.file_path}`)
  } catch (error) {
    showError(errorMessage(error, 'Die PDF-Beilagen konnten nicht erstellt werden.'))
  } finally {
    exportingPdf.value = false
  }
}

async function exportExcel(): Promise<void> {
  exportingExcel.value = true
  try {
    const result = await window.api.exports.excel(activeYear.value)
    showSuccess(`Excel-Datei gespeichert: ${result.file_path}`)
  } catch (error) {
    showError(errorMessage(error, 'Die Excel-Datei konnte nicht erstellt werden.'))
  } finally {
    exportingExcel.value = false
  }
}

function continueFromFigures(): void {
  step.value = 'finalisieren'
}

// ─── Trail placement ───────────────────────────────────────────────────
// A closed year opens at the export; an open one at the start of the trail. Placing it after a
// load or a year switch isn't a step the user took, so the trail only moves once it is placed.
const placed = ref(false)
const trailMotion = ref(false)
watch(loading, async (isLoading) => {
  if (isLoading || placed.value) return
  placed.value = true
  const start: Stop = isFinalized.value ? 'exportieren' : 'pruefen'
  furthestVisited.value = stops.findIndex((stop) => stop.id === start)
  figureTab.value = 'formular14'
  step.value = start
  await nextTick()
  trailMotion.value = placed.value
})

const reached = computed(() => (isFinalized.value ? stops.length - 1 : furthestVisited.value))

loadSnapshots()

watch(activeYear, (year) => {
  previousYearRef.value = year - 1
  placed.value = false
  trailMotion.value = false
  loadSnapshots()
  // Book values and depreciation come per active year; the other sources reload themselves.
  void loadAssets()
})

// Leaving Abschlusswerte by any route (button or trail) saves the closing balances first, so
// Finalisieren never shows figures other than the ones it will freeze.
watch(step, async (next, previous) => {
  if (previous !== 'abschlusswerte' || next === 'abschlusswerte') return
  if (isFinalized.value || !snapshotDirty.value) return
  if (!(await saveSnapshot())) step.value = 'abschlusswerte'
})
</script>

<template>
  <PageShell
    :title="`Jahresabschluss ${activeYear}`"
    subtitle="Grundlage für Formular 14, Selbständigerwerbende."
  >
    <template #actions>
      <span v-if="currentSnapshot?.finalized_at" class="text-small text-ink-3 tabular">
        {{ formatDateTime(currentSnapshot.finalized_at) }}
      </span>
      <StatusPill :variant="isLegacy ? 'caution' : isFinalized ? 'positive' : 'neutral'">
        {{ isLegacy ? 'Alter Abschluss' : isFinalized ? 'Abgeschlossen' : 'Offen' }}
      </StatusPill>
    </template>

    <template #tabs>
      <Trail
        v-model:current="step"
        :stops="stops"
        :reached="reached"
        :done="yearEndStatus === 'finalized'"
        :animate="trailMotion"
        label="Schritte zum Jahresabschluss"
        class="max-w-measure pb-4"
      />
    </template>

    <div class="flex flex-col gap-6">
      <div v-if="isLegacy" class="max-w-measure rounded-md bg-caution-wash p-4 text-small text-ink">
        <p class="mb-1 font-semibold text-caution">
          Alter Abschluss, nicht vollständig eingefroren
        </p>
        <p>
          Dieses Jahr wurde abgeschlossen, bevor Pioneer den Bericht eingefroren hat. Die Zahlen
          hier sind neu gerechnet, nicht die damals abgeschlossenen. Heb den Abschluss auf und
          schliess das Jahr erneut ab, um einen eingefrorenen Bericht zu erhalten.
        </p>
      </div>

      <div v-if="loadError" class="max-w-measure rounded-md border border-line p-4">
        <p class="text-body font-semibold text-ink">Die Daten zum Jahresabschluss fehlen.</p>
        <p class="mt-1 text-small break-all text-ink-2">{{ loadError }}</p>
        <Button class="mt-4" size="sm" @click="reloadAll">Erneut laden</Button>
      </div>

      <div
        v-else-if="!placed"
        class="flex flex-col gap-3"
        aria-label="Jahresabschluss wird geladen"
      >
        <div class="h-5 w-56 animate-pulse rounded-sm bg-hover" />
        <div class="h-4 w-full animate-pulse rounded-sm bg-hover" />
        <div class="h-4 w-2/3 animate-pulse rounded-sm bg-hover" />
      </div>

      <!-- Prüfen -->
      <section v-else-if="step === 'pruefen'" class="flex max-w-measure flex-col gap-6">
        <div>
          <h2 class="text-heading font-semibold text-ink">Prüfen</h2>
          <p class="mt-1 text-small text-ink-2">
            Was vor dem Abschluss noch fehlt oder nicht zusammenpasst.
          </p>
        </div>

        <ul v-if="checks.length > 0" class="flex flex-col border-t border-line-subtle">
          <li
            v-for="check in checks"
            :key="check.id"
            class="flex items-start gap-3 border-b border-line-subtle py-3"
          >
            <PhWarningCircle class="mt-0.5 size-icon shrink-0 text-caution" aria-hidden="true" />
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <p class="text-body text-ink">{{ check.title }}</p>
              <p v-if="check.detail" class="text-small text-ink-2">{{ check.detail }}</p>
              <RouterLink
                v-if="check.link"
                :to="check.link.to"
                class="mt-1 inline-flex items-center gap-1 self-start rounded-sm text-small font-medium text-ink underline decoration-line-control underline-offset-4 transition-colors duration-hover ease-out hover:decoration-ink"
              >
                {{ check.link.label }}
                <PhArrowRight class="size-icon-dense" aria-hidden="true" />
              </RouterLink>
              <div v-if="check.id === 'previous-year'" class="mt-1">
                <Button size="sm" :disabled="savingSnapshot" @click="createPreviousYearSnapshot">
                  Vorjahres-Snapshot {{ previousYearRef }} anlegen
                </Button>
              </div>
            </div>
          </li>
        </ul>
        <p v-else class="flex items-center gap-2 text-body text-ink">
          <PhCheckCircle class="size-icon shrink-0 text-positive" aria-hidden="true" />
          Nichts offen. Die Zahlen sind bereit.
        </p>

        <div>
          <Button variant="signal" @click="step = 'abschlusswerte'">
            Weiter zu den Abschlusswerten
          </Button>
        </div>
      </section>

      <!-- Abschlusswerte -->
      <section v-else-if="step === 'abschlusswerte'" class="flex flex-col gap-6">
        <dl class="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4">
          <div>
            <dt class="text-small text-ink-2">Einnahmen <span class="text-ink-3">CHF</span></dt>
            <dd class="mt-1 text-figure font-medium text-ink tabular">
              {{ formatAmount(incomeTotal) }}
            </dd>
          </div>
          <div>
            <dt class="text-small text-ink-2">
              Geschäftsausgaben <span class="text-ink-3">CHF</span>
            </dt>
            <dd class="mt-1 text-figure font-medium text-ink tabular">
              {{ formatAmount(deductibleExpensesGross) }}
            </dd>
          </div>
          <div>
            <dt class="text-small text-ink-2">
              Abschreibungen <span class="text-ink-3">CHF</span>
            </dt>
            <dd class="mt-1 text-figure font-medium text-ink tabular">
              {{ formatAmount(depreciationTotal) }}
            </dd>
          </div>
          <div>
            <dt class="text-small text-ink-2">
              Gewinn (Ziffer 5) <span class="text-ink-3">CHF</span>
            </dt>
            <dd class="mt-1 text-figure font-medium text-ink tabular">
              {{ formatAmount(formularGewinn) }}
            </dd>
          </div>
        </dl>

        <Tabs v-model="figureTab" :tabs="figureTabs" />

        <Formular14Tab
          v-if="figureTab === 'formular14'"
          :requires-first-year-setup="requiresFirstYearSetup"
          :income-total="incomeTotal"
          :receivables-end="snapshotForm.receivables_end"
          :previous-receivables-end="previousReceivablesEnd"
          :formular-umsatz="formularUmsatz"
          :formular-bruttogewinn="formularBruttogewinn"
          :deductible-expenses-gross="deductibleExpensesGross"
          :depreciation-total="depreciationTotal"
          :disposed-assets-book-value="disposedAssetsBookValue"
          :supplier-payables-diff="supplierPayablesDiff"
          :formular-privatanteile-abzug="privateShareExpenses"
          :formular-geschaeftsunkosten="formularGeschaeftsunkosten"
          :formular-gewinn="formularGewinn"
          :active-year="activeYear"
          :previous-year-ref="previousYearRef"
          :current-supplier-payables="supplierPayablesFromReport"
          :previous-supplier-payables="previousSupplierPayablesFromSnapshot"
        />
        <ExpensesTab
          v-else-if="figureTab === 'expenses'"
          :deductible-expenses-gross="deductibleExpensesGross"
          :deductible-expenses-effective="deductibleExpensesEffective"
          :private-share-expenses="privateShareExpenses"
          :non-deductible-expenses="nonDeductibleExpenses"
          :category-breakdown="categoryBreakdown"
        />
        <DepreciationTab
          v-else-if="figureTab === 'depreciation'"
          :depreciation-rows="depreciationRows"
          :depreciation-total="depreciationTotal"
          :active-year="activeYear"
        />
        <PrivateTab
          v-else-if="figureTab === 'private'"
          :private-deposits-explicit="privateDepositsExplicit"
          :private-deposits-implicit="privateDepositsImplicit"
          :private-withdrawals="privateWithdrawals"
          :private-net-movement="privateNetMovement"
        />
        <NetWorthTab
          v-else-if="figureTab === 'networth'"
          v-model="snapshotForm"
          :is-finalized="isFinalized"
          :asset-book-value-active="assetBookValueActive"
          :computed-receivables-current="computedReceivablesCurrent"
          :saving="savingSnapshot"
          :active-year="activeYear"
          @save="saveSnapshot"
        />
        <AHVTab
          v-else-if="figureTab === 'ahv' && report"
          :ahv="report.secondaryEstimates.ahv"
          :fak="report.secondaryEstimates.fak"
        />

        <div>
          <Button
            variant="signal"
            :disabled="savingSnapshot"
            :loading="savingSnapshot"
            @click="continueFromFigures"
          >
            Weiter zum Abschluss
          </Button>
        </div>
      </section>

      <!-- Finalisieren -->
      <section v-else-if="step === 'finalisieren'" class="flex max-w-measure flex-col gap-6">
        <div>
          <h2 class="text-heading font-semibold text-ink">
            {{ isFinalized ? 'Das Jahr ist abgeschlossen' : 'Jahr abschliessen' }}
          </h2>
          <p class="mt-1 text-small text-ink-2">
            <template v-if="isFinalized && currentSnapshot?.finalized_at">
              Abgeschlossen am {{ formatDateTime(currentSnapshot.finalized_at) }}. Rechnungen,
              Ausgaben und Zahlungen aus {{ activeYear }} sind schreibgeschützt.
            </template>
            <template v-else>
              Der Abschluss friert die Zahlen ein. Exporte und spätere Auswertungen lesen dann
              diesen Stand.
            </template>
          </p>
        </div>

        <div>
          <FigureRow label="Bankguthaben" :amount="bankBalanceFromReport" />
          <FigureRow label="+ Kundenguthaben" :amount="receivablesEndFromReport" />
          <FigureRow label="− Lieferantenverbindlichkeiten" :amount="supplierPayablesFromReport" />
          <FigureRow label="+ Anlagen (Buchwert)" :amount="assetBookValueActive" />
          <FigureRow label="Vermögenslage" :amount="netWorth" total />
          <FigureRow class="mt-4" label="Gewinn (Ziffer 5)" :amount="formularGewinn" total />
        </div>

        <p v-if="!isFinalized && requiresFirstYearSetup" class="text-small text-ink-2">
          Zuerst braucht es den Vorjahres-Snapshot {{ previousYearRef }}. Du legst ihn unter Prüfen
          an.
        </p>

        <div class="flex flex-wrap gap-2">
          <template v-if="isFinalized">
            <Button variant="signal" @click="step = 'exportieren'">Weiter zum Export</Button>
            <Button variant="danger" :disabled="savingSnapshot" @click="unfinalizeYear">
              Abschluss aufheben
            </Button>
          </template>
          <template v-else>
            <Button
              variant="signal"
              :disabled="savingSnapshot || requiresFirstYearSetup"
              :loading="savingSnapshot"
              @click="finalizeYear"
            >
              Jahr {{ activeYear }} abschliessen
            </Button>
            <Button variant="ghost" @click="step = 'exportieren'"
              >Ohne Abschluss exportieren</Button
            >
          </template>
        </div>
      </section>

      <!-- Exportieren -->
      <section v-else class="flex max-w-measure flex-col gap-6">
        <div>
          <h2 class="text-heading font-semibold text-ink">Exportieren</h2>
          <p class="mt-1 text-small text-ink-2">
            <template v-if="isFinalized && !isLegacy">
              PDF-Beilagen und Excel-Datei für {{ activeYear }}, nach dem Stand des Abschlusses vom
              {{ formatDateTime(currentSnapshot?.finalized_at ?? null) }}.
            </template>
            <template v-else>
              PDF-Beilagen und Excel-Datei für {{ activeYear }}. Das Jahr ist nicht abgeschlossen,
              die Zahlen können sich also noch ändern.
            </template>
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <Button
            variant="signal"
            :disabled="exportingPdf"
            :loading="exportingPdf"
            @click="exportYearEndPdf"
          >
            PDF-Beilagen exportieren
          </Button>
          <Button :disabled="exportingExcel" :loading="exportingExcel" @click="exportExcel">
            Excel exportieren
          </Button>
        </div>

        <p class="text-small text-ink-3">
          Die Dateien werden bei jedem Export aus den Buchungen neu gerechnet. Solange niemand
          Buchungen eines abgeschlossenen Jahres ändert, stimmen Export und Abschluss überein.
        </p>
      </section>
    </div>
  </PageShell>
</template>

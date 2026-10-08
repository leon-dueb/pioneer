<script setup lang="ts">
// Einnahmen: invoices (generated and imported) and direct income in one ledger, with the selected
// record in the docked inspector. A payment linked to an invoice is never a second row; the
// invoice's paid status stands for it (lib/income-list.ts).
//
// Other views link here with ?customer=<id> (sets the Kunde filter) and ?select=invoice-<id> or
// ?select=transaction-<id> (selects that row, switching to its Geschäftsjahr if needed); both are
// applied once and then dropped from the URL.
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PhPlus, PhUploadSimple } from '@phosphor-icons/vue'
import type { Customer, Invoice, Project } from '../../../shared/types'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import { useInvoices } from '../composables/useInvoices'
import { useTransactions } from '../composables/useTransactions'
import { useFeedback } from '../composables/useFeedback'
import { useListState } from '../composables/useListState'
import { useSoftDelete } from '../composables/useSoftDelete'
import { statusOptions, toCents } from '../lib/list-state'
import {
  INCOME_STATUS_LABELS,
  INCOME_TOTAL_NOTE,
  buildIncomeRows,
  countsTowardTotal,
  incomeStatusPill,
  toIncomeRows,
  type IncomeRow,
  type IncomeStatus
} from '../lib/income-list'
import PageShell from '../components/ui/PageShell.vue'
import LedgerLayout from '../components/ui/LedgerLayout.vue'
import LedgerTable, { type LedgerColumn } from '../components/ui/LedgerTable.vue'
import ListToolbar from '../components/ui/ListToolbar.vue'
import NoResults from '../components/ui/NoResults.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import TrailDrawing from '../components/ui/drawings/TrailDrawing.vue'
import Inspector from '../components/ui/Inspector.vue'
import Button from '../components/ui/Button.vue'
import Select, { type SelectOption } from '../components/ui/Select.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import IncomeTabs from '../components/invoices/IncomeTabs.vue'
import InvoiceInspector from '../components/invoices/InvoiceInspector.vue'
import DirectIncomeInspector from '../components/invoices/DirectIncomeInspector.vue'
import { errorMessage } from '../lib/error-message'
import { useToday } from '../composables/useToday'

const router = useRouter()
const route = useRoute()
const { showError, showInfo } = useFeedback()
const { softDelete } = useSoftDelete()

const {
  invoices,
  loading: invoicesLoading,
  error: invoicesError,
  load: loadInvoices,
  upsertLocal,
  removeLocal
} = useInvoices(activeYear)
const {
  transactions,
  loading: transactionsLoading,
  error: transactionsError,
  load: loadTransactions,
  removeLocal: removeTransactionLocal
} = useTransactions(activeYear)

const customers = ref<Customer[]>([])
const projects = ref<Project[]>([])
const selectedKey = ref<string | null>(null)

const today = useToday()
const loading = computed(() => invoicesLoading.value || transactionsLoading.value)
const error = computed(() => invoicesError.value || transactionsError.value)

const customerNames = computed(() => new Map(customers.value.map((c) => [c.id, c.name])))
const customerName = (id: number): string => customerNames.value.get(id) ?? 'Unbekannter Kunde'

const list = useListState(
  'invoices',
  { sort: { key: 'date', dir: 'desc' }, filters: { customer: null } },
  () => ({
    status: INCOME_STATUS_LABELS,
    filters: { customer: { name: 'Kunde', value: (value) => customerName(Number(value)) } }
  })
)

const rows = computed(() =>
  toIncomeRows(buildIncomeRows(invoices.value, transactions.value), customerName, today.value)
)

const STATUS_ORDER: Record<IncomeStatus, number> = {
  draft: 0,
  overdue: 1,
  due_soon: 2,
  sent: 3,
  paid: 4,
  cancelled: 5
}

const result = list.apply(rows, {
  search: ['number', 'internalNumber', 'customer', 'description'],
  amount: (row) => toCents(row.amount),
  date: (row) => row.date,
  status: (row) => row.status,
  filters: { customer: (row, value) => row.customerId === Number(value) },
  sort: {
    number: (row) => row.number,
    party: (row) => row.customer || row.description,
    date: (row) => row.date,
    status: (row) => STATUS_ORDER[row.status],
    amount: (row) => toCents(row.amount)
  }
})

const visible = computed(() => result.value.visible)

/** Drafts and cancelled invoices aren't income; the totals leave them out and say so. */
function incomeCents(subset: IncomeRow[]): number {
  return subset.reduce(
    (sum, row) => (countsTowardTotal(row.status) ? sum + toCents(row.amount) : sum),
    0
  )
}
const totalCents = computed(() => incomeCents(visible.value))

const statusFilter = computed(() => statusOptions(INCOME_STATUS_LABELS, result.value.counts))

const customerOptions = computed<SelectOption[]>(() => [
  { value: null, label: 'Alle Kunden' },
  ...[...customers.value]
    .sort((a, b) => a.name.localeCompare(b.name, 'de-CH'))
    .map((customer) => ({ value: customer.id, label: customer.name }))
])

const columns: LedgerColumn<IncomeRow>[] = [
  { key: 'number', label: 'Nr.', width: '7.75rem', sortable: true, mono: true },
  { key: 'party', label: 'Kunde / Beschreibung', sortable: true },
  { key: 'date', label: 'Datum', kind: 'date', width: '6.5rem', sortable: true },
  { key: 'status', label: 'Status', width: '11rem', sortable: true },
  {
    key: 'amount',
    label: 'Betrag',
    unit: 'CHF',
    kind: 'amount',
    width: '8rem',
    sortable: true,
    value: (row) => toCents(row.amount)
  }
]

const selectedRow = computed(() => visible.value.find((row) => row.key === selectedKey.value))
const selectedInvoiceRow = computed(() => {
  const row = selectedRow.value
  return row?.invoice ? (row as IncomeRow & { invoice: Invoice }) : null
})
const selectedIncomeRow = computed(() => {
  const row = selectedRow.value
  return row?.transaction
    ? (row as IncomeRow & { transaction: NonNullable<IncomeRow['transaction']> })
    : null
})

/** Payment dates by invoice, from the payment transactions the list itself hides. */
const paidOn = computed(() => {
  const map = new Map<number, string>()
  for (const transaction of transactions.value) {
    if (transaction.type === 'income' && transaction.invoice_id !== null) {
      map.set(transaction.invoice_id, transaction.date)
    }
  }
  return map
})

// A selection the filters hide is dropped, so the inspector never shows an invisible row.
watch(visible, (current) => {
  if (selectedKey.value && !current.some((row) => row.key === selectedKey.value)) {
    selectedKey.value = null
  }
})

function applyRouteQuery(): void {
  const query = { ...route.query }
  let changed = false

  if (typeof query.customer === 'string') {
    const id = Number(query.customer)
    if (Number.isInteger(id) && id > 0) {
      list.reset()
      list.setFilter('customer', id)
    }
    delete query.customer
    changed = true
  }

  if (typeof query.select === 'string') {
    if (loading.value) {
      // Wait for the rows; the watcher below calls back once they are there.
      if (changed) router.replace({ path: route.path, query })
      return
    }
    const key = query.select
    if (rows.value.some((row) => row.key === key)) {
      if (!visible.value.some((row) => row.key === key)) list.reset()
      selectedKey.value = key
    } else if (yearLookupFor !== key) {
      // Not in this year's rows: it may belong to another Geschäftsjahr. Keep ?select= so the
      // reload after the switch selects it.
      yearLookupFor = key
      if (changed) router.replace({ path: route.path, query })
      void openYearOf(key)
      return
    }
    yearLookupFor = null
    delete query.select
    changed = true
  }

  if (changed) router.replace({ path: route.path, query })
}

let yearLookupFor: string | null = null

/** Switches to the year a linked record belongs to, or drops the link if there is none. */
async function openYearOf(key: string): Promise<void> {
  const match = /^(invoice|transaction)-(\d+)$/.exec(key)
  let year: number | null = null
  try {
    const id = Number(match?.[2])
    const record = !match
      ? null
      : match[1] === 'invoice'
        ? await window.api.invoices.get(id)
        : await window.api.transactions.get(id)
    year = record ? Number(record.date.slice(0, 4)) : null
  } catch {
    year = null
  }
  if (year === null || year === activeYear.value) {
    applyRouteQuery()
    return
  }
  try {
    await updateActiveYear(year)
    showInfo(`Geschäftsjahr ${year} geöffnet. Dort liegt dieser Eintrag.`)
  } catch (error) {
    showError(`Das Geschäftsjahr ${year} konnte nicht geöffnet werden: ${errorMessage(error)}`)
    applyRouteQuery()
  }
}

watch([loading, () => rows.value.length], () => {
  if (typeof route.query.select === 'string') applyRouteQuery()
})

onMounted(async () => {
  applyRouteQuery()
  try {
    ;[customers.value, projects.value] = await Promise.all([
      window.api.customers.list(),
      window.api.settings.getActiveProjects()
    ])
  } catch (e) {
    showError(`Kunden und Projekte konnten nicht geladen werden: ${errorMessage(e)}`)
  }
})

async function reloadAll(): Promise<void> {
  await Promise.all([loadInvoices(), loadTransactions()])
}

function canDelete(row: IncomeRow): boolean {
  return row.kind === 'transaction' || row.status === 'draft' || row.status === 'cancelled'
}

function openEditor(row: IncomeRow): void {
  if (row.kind === 'transaction') {
    router.push(`/income/${row.id}/edit`)
    return
  }
  if (row.status === 'paid') {
    showInfo('Bezahlte Rechnungen sind schreibgeschützt. Mach zuerst die Zahlung rückgängig.')
    return
  }
  if (row.status === 'cancelled') {
    showInfo('Stornierte Rechnungen sind schreibgeschützt. Heb zuerst das Storno auf.')
    return
  }
  router.push(row.imported ? `/income/import?invoice=${row.id}` : `/invoices/${row.id}/edit`)
}

async function deleteRow(row: IncomeRow): Promise<void> {
  if (!canDelete(row)) {
    showInfo('Nur Entwürfe und stornierte Rechnungen lassen sich löschen. Storniere sie zuerst.')
    return
  }
  const index = visible.value.findIndex((entry) => entry.key === row.key)
  const neighbour = visible.value[index + 1] ?? visible.value[index - 1] ?? null
  await softDelete({
    run: () =>
      row.kind === 'invoice'
        ? window.api.invoices.softDelete(row.id)
        : window.api.transactions.softDelete(row.id),
    key: row.key,
    label: row.kind === 'invoice' ? `Rechnung ${row.number}` : 'Einnahme',
    onDone: () => {
      if (row.kind === 'invoice') removeLocal(row.id)
      else removeTransactionLocal(row.id)
      if (selectedKey.value === row.key) selectedKey.value = neighbour?.key ?? null
    },
    onRestored: async () => {
      await reloadAll()
      selectedKey.value = row.key
    }
  })
}

function onInvoiceUpdated(invoice: Invoice): void {
  upsertLocal(invoice)
  // A payment adds or removes a transaction; reload them so "Bezahlt am" follows.
  void loadTransactions()
}
</script>

<template>
  <PageShell title="Einnahmen" fill>
    <template #tabs>
      <IncomeTabs />
    </template>
    <template #actions>
      <Button :icon="PhUploadSimple" @click="router.push('/income/import')">PDF importieren</Button>
      <Button @click="router.push('/income/new')">Einnahme erfassen</Button>
      <Button variant="signal" :icon="PhPlus" @click="router.push('/invoices/new')">
        Rechnung erstellen
      </Button>
    </template>

    <LedgerLayout>
      <template #toolbar>
        <ListToolbar
          v-model:search="list.state.search"
          v-model:status="list.state.status"
          v-model:period="list.state.period"
          :status-options="statusFilter"
          :chips="list.activeChips"
          :shown="visible.length"
          :total="result.total"
          :total-cents="totalCents"
          search-placeholder="Nummer, Kunde, Beschreibung, Betrag"
          @clear="list.reset()"
        >
          <template #filters>
            <div class="w-48">
              <Select
                :model-value="list.state.filters.customer"
                :options="customerOptions"
                aria-label="Kunde"
                @update:model-value="list.setFilter('customer', $event)"
              />
            </div>
          </template>
        </ListToolbar>
      </template>

      <LedgerTable
        v-model:sort="list.state.sort"
        v-model:selected-key="selectedKey"
        :columns="columns"
        :rows="visible"
        row-key="key"
        label="Einnahmen"
        :loading="loading"
        :group-by="list.state.sort.key === 'date' ? (row) => row.date : undefined"
        :group-total="incomeCents"
        :total="{ label: 'Total', note: INCOME_TOTAL_NOTE, cents: totalCents }"
        @open="openEditor"
        @delete="deleteRow"
      >
        <template #cell-party="{ row }">
          <template v-if="row.kind === 'invoice'">
            <span class="text-ink">{{ row.customer }}</span>
            <span v-if="row.description" class="text-ink-2"> · {{ row.description }}</span>
          </template>
          <template v-else>
            <span class="text-ink">{{ row.description || 'Einnahme' }}</span>
            <span class="text-ink-3"> · Direkte Einnahme</span>
          </template>
        </template>
        <template #cell-status="{ row }">
          <StatusPill :variant="incomeStatusPill(row.status, row.dueDate, today).variant">
            {{ incomeStatusPill(row.status, row.dueDate, today).label }}
          </StatusPill>
        </template>
        <template #empty>
          <div v-if="error" class="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p class="text-body text-ink-2">Einnahmen konnten nicht geladen werden: {{ error }}</p>
            <Button size="sm" @click="reloadAll">Erneut laden</Button>
          </div>
          <EmptyState
            v-else-if="result.total === 0"
            title="Noch keine Rechnungen"
            description="Die erste schreibt sich am schwersten."
          >
            <template #drawing><TrailDrawing /></template>
            <Button @click="router.push('/invoices/new')">Rechnung erstellen</Button>
          </EmptyState>
          <NoResults v-else @clear="list.reset()" />
        </template>
      </LedgerTable>

      <template #inspector>
        <InvoiceInspector
          v-if="selectedInvoiceRow"
          :key="selectedInvoiceRow.key"
          :row="selectedInvoiceRow"
          :projects="projects"
          :paid-on="paidOn.get(selectedInvoiceRow.id) ?? null"
          @close="selectedKey = null"
          @updated="onInvoiceUpdated"
          @edit="openEditor(selectedInvoiceRow)"
          @delete="deleteRow(selectedInvoiceRow)"
        />
        <DirectIncomeInspector
          v-else-if="selectedIncomeRow"
          :key="selectedIncomeRow.key"
          :row="selectedIncomeRow"
          @close="selectedKey = null"
          @edit="openEditor(selectedIncomeRow)"
          @delete="deleteRow(selectedIncomeRow)"
        />
        <Inspector v-else empty />
      </template>
    </LedgerLayout>
  </PageShell>
</template>

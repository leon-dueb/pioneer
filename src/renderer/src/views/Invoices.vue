<script setup lang="ts">
// Task 9 (Pioneer refinement): the Einnahmen (income) screen. Combines Pioneer
// invoices with standalone income transactions into one list via buildIncomeRows
// (lib/income-list.ts) — a payment transaction linked to an invoice is never shown as a
// second row (it's already represented by the invoice's paid status). Rebuilt on
// PageShell/RecordList/RecordDetail (Task 8's shared shell) inside the existing
// ResponsiveListDetail split-view wrapper, which still owns the desktop/mobile responsive
// switch itself.
import { computed, onMounted, ref, watch } from 'vue'
import { PhFilePlus, PhReceipt, PhUploadSimple } from '@phosphor-icons/vue'
import { useRoute, useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useInvoices } from '../composables/useInvoices'
import { useTransactions } from '../composables/useTransactions'
import { useMinWidth } from '../composables/useMinWidth'
import { useFeedback } from '../composables/useFeedback'
import { useToast } from '../composables/useToast'
import { useDialog } from '../composables/useDialog'
import type { Customer, Invoice, Project } from '../../../shared/types'
import { formatCurrency, formatDate } from '../lib/formatters'
import { getEffectiveInvoiceStatus } from '../lib/invoice-status'
import { buildIncomeRows, type IncomeListEntry } from '../lib/income-list'
import Button from '../components/ui/button/Button.vue'
import Badge from '../components/ui/Badge.vue'
import PageShell from '../components/ui/PageShell.vue'
import RecordList from '../components/ui/RecordList.vue'
import RecordDetail from '../components/ui/RecordDetail.vue'
import SearchFilterBar from '../components/ui/SearchFilterBar.vue'
import FilterSelect from '../components/ui/FilterSelect.vue'
import InvoiceDetailPanel from '../components/invoices/InvoiceDetailPanel.vue'
import InvoiceRowItem from '../components/invoices/InvoiceRowItem.vue'
import ResponsiveListDetail from '../components/ui/ResponsiveListDetail.vue'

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

const router = useRouter()
const route = useRoute()
const isWideDetail = useMinWidth(1440)
const { showError } = useFeedback()
const toast = useToast()
const dialog = useDialog()

const customers = ref<Customer[]>([])
const projects = ref<Project[]>([])

const activeFilter = ref<string>('all')
const searchQuery = ref('')

const selectedKey = ref<string | null>(null)
const isPanelOpen = ref(false)
const initialSelectApplied = ref(false)

const todayIso = new Date().toISOString().split('T')[0]

const loading = computed(() => invoicesLoading.value || transactionsLoading.value)
const error = computed(() => invoicesError.value || transactionsError.value)

const customerMap = computed(() => {
  const map = new Map<number, Customer>()
  for (const c of customers.value) map.set(c.id, c)
  return map
})
const projectMap = computed(() => {
  const map = new Map<string, Project>()
  for (const p of projects.value) map.set(p.id, p)
  return map
})

function effectiveStatusOf(entry: IncomeListEntry): string {
  if (entry.kind === 'invoice') {
    return getEffectiveInvoiceStatus(entry.invoice, todayIso)
  }
  // A standalone income transaction is, by construction, already a completed cash movement.
  return 'paid'
}

const allEntries = computed<IncomeListEntry[]>(() =>
  buildIncomeRows(invoices.value, transactions.value)
)

const filteredEntries = computed(() =>
  allEntries.value.filter((entry) => {
    const effectiveStatus = effectiveStatusOf(entry)

    if (activeFilter.value === 'open') {
      if (effectiveStatus !== 'sent' && effectiveStatus !== 'overdue') return false
    } else if (activeFilter.value === 'overdue') {
      if (effectiveStatus !== 'overdue') return false
    } else if (activeFilter.value === 'paid') {
      if (effectiveStatus !== 'paid') return false
    } else if (activeFilter.value === 'draft') {
      if (effectiveStatus !== 'draft') return false
    }

    if (!searchQuery.value.trim()) return true
    const query = searchQuery.value.trim().toLowerCase()

    if (entry.kind === 'invoice') {
      const customerName =
        customerMap.value.get(entry.invoice.customer_id)?.name.toLowerCase() || ''
      return (
        customerName.includes(query) ||
        entry.invoice.number.toLowerCase().includes(query) ||
        (entry.invoice.notes?.toLowerCase() || '').includes(query) ||
        (entry.invoice.description?.toLowerCase() || '').includes(query)
      )
    }

    return (
      (entry.transaction.description?.toLowerCase() || '').includes(query) ||
      (entry.transaction.notes?.toLowerCase() || '').includes(query) ||
      (entry.transaction.account_name?.toLowerCase() || '').includes(query)
    )
  })
)

const hasFilters = computed(() => activeFilter.value !== 'all' || searchQuery.value !== '')

const rows = computed(() =>
  filteredEntries.value.map((entry) => {
    if (entry.kind === 'invoice') {
      return {
        key: entry.key,
        kind: 'invoice' as const,
        ...entry.invoice,
        _customerName: customerMap.value.get(entry.invoice.customer_id)?.name || 'Unbekannt',
        _projectName: entry.invoice.project_id
          ? projectMap.value.get(entry.invoice.project_id)?.name || null
          : null,
        _effectiveStatus: effectiveStatusOf(entry)
      } as Record<string, unknown>
    }
    return {
      key: entry.key,
      kind: 'transaction' as const,
      ...entry.transaction,
      _effectiveStatus: 'paid'
    } as Record<string, unknown>
  })
)

const selectedRow = computed(() => rows.value.find((row) => row.key === selectedKey.value) ?? null)

const paidSum = computed(() =>
  filteredEntries.value
    .filter((entry) => effectiveStatusOf(entry) === 'paid')
    .reduce(
      (sum, entry) =>
        sum + (entry.kind === 'invoice' ? entry.invoice.total : entry.transaction.amount),
      0
    )
)
const totalSum = computed(() =>
  filteredEntries.value.reduce(
    (sum, entry) =>
      sum + (entry.kind === 'invoice' ? entry.invoice.total : entry.transaction.amount),
    0
  )
)

const loadDependencies = async () => {
  customers.value = await window.api.customers.list()
  projects.value = await window.api.settings.getActiveProjects()
}

const reloadAll = async () => {
  await Promise.all([loadInvoices(), loadTransactions()])
}

onMounted(async () => {
  try {
    await loadDependencies()
  } catch (e) {
    showError(
      `Stammdaten konnten nicht geladen werden: ${e instanceof Error ? e.message : String(e)}`
    )
  }
})

const openDetail = (key: string) => {
  selectedKey.value = key
  if (!isWideDetail.value) {
    isPanelOpen.value = true
  }
}

// Preselect the record the user just created/edited/imported (InvoiceTransactionWizardPage.vue,
// IncomeImportPage.vue, DirectIncomePage.vue all navigate back here with ?select=<key>) — applied
// once, then stripped from the URL so it doesn't re-fire on an unrelated reload.
watch(
  rows,
  (currentRows) => {
    if (initialSelectApplied.value) return
    if (currentRows.length === 0) return

    const requested = typeof route.query.select === 'string' ? route.query.select : null
    if (requested && currentRows.some((row) => row.key === requested)) {
      selectedKey.value = requested
      initialSelectApplied.value = true
      const nextQuery = { ...route.query }
      delete nextQuery.select
      router.replace({ path: route.path, query: nextQuery })
      return
    }

    initialSelectApplied.value = true
    if (!selectedKey.value) {
      selectedKey.value = currentRows[0].key as string
    }
  },
  { immediate: true }
)

watch([rows, isWideDetail], ([currentRows, wide]) => {
  if (currentRows.length === 0) {
    selectedKey.value = null
    isPanelOpen.value = false
    return
  }
  if (!currentRows.some((row) => row.key === selectedKey.value)) {
    selectedKey.value = currentRows[0].key as string
  }
  if (wide) {
    isPanelOpen.value = false
  }
})

const resetFilters = () => {
  activeFilter.value = 'all'
  searchQuery.value = ''
}

const handleInvoiceUpdated = (row: Record<string, unknown>) => {
  upsertLocal(row as unknown as Invoice)
}

async function deleteStandaloneIncome(row: Record<string, unknown>): Promise<void> {
  const id = row.id as number
  const confirmed = await dialog.confirm({
    title: 'Einnahme löschen',
    message: `Möchtest du die Einnahme "${(row.description as string) || ''}" wirklich löschen?`,
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!confirmed) return

  try {
    const result = await window.api.transactions.softDelete(id)
    removeTransactionLocal(id)
    toast.show('success', 'Einnahme gelöscht.', 6000, {
      label: 'Rückgängig',
      run: async () => {
        const restoreResult = await window.api.trash.restore(result.batchId)
        if (!restoreResult.restored) {
          throw new Error(restoreResult.reason)
        }
        await loadTransactions()
      }
    })
  } catch (error) {
    showError(`Löschen fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  }
}

async function openStandaloneReceipt(row: Record<string, unknown>): Promise<void> {
  const filePath = row.file_path as string | null
  if (!filePath) return
  try {
    await window.api.transactions.openReceipt(filePath)
  } catch (error) {
    showError(
      `Beleg konnte nicht geöffnet werden: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

function editStandaloneIncome(row: Record<string, unknown>): void {
  router.push(`/income/${row.id as number}/edit?source=invoices`)
}
</script>

<template>
  <PageShell title="Einnahmen" :subtitle="`Rechnungen und direkte Einnahmen · ${activeYear}`">
    <template #actions>
      <Button variant="secondary" @click="router.push('/income/import')">
        <PhUploadSimple :size="15" class="mr-1" />
        PDF hinzufügen
      </Button>
      <Button variant="secondary" @click="router.push('/income/new')">Direkte Einnahme</Button>
      <Button variant="primary" @click="router.push('/invoices/new')">
        <PhFilePlus :size="15" class="mr-1" />
        Rechnung erstellen
      </Button>
    </template>

    <div class="h-full w-full flex flex-col space-y-4">
      <SearchFilterBar
        v-model="searchQuery"
        placeholder="Suche"
        :has-active-filters="hasFilters"
        :default-collapsed="true"
        @reset="resetFilters"
      >
        <template #filters>
          <FilterSelect v-model="activeFilter" :active="activeFilter !== 'all'" aria-label="Status">
            <option value="all">Status</option>
            <option value="open">Offen</option>
            <option value="overdue">Überfällig</option>
            <option value="paid">Bezahlt</option>
            <option value="draft">Entwurf</option>
          </FilterSelect>
        </template>
      </SearchFilterBar>

      <ResponsiveListDetail
        :is-wide="isWideDetail"
        :panel-open="isPanelOpen"
        panel-title="Einnahme"
        desktop-title="Details"
        :has-selection="!!selectedRow"
        empty-text="Wähle einen Eintrag aus, um die Details zu sehen."
        @close-panel="isPanelOpen = false"
      >
        <template #list>
          <div
            class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col min-h-0"
          >
            <RecordList
              :loading="loading"
              :error="error"
              :empty="!loading && !error && allEntries.length === 0"
              :filtered-empty="
                !loading && !error && allEntries.length > 0 && filteredEntries.length === 0
              "
              @retry="reloadAll"
              @clear-filters="resetFilters"
            >
              <template #empty>
                <div class="flex flex-col items-center gap-3 text-center px-6 py-16">
                  <PhReceipt :size="28" class="text-text-muted" />
                  <p class="text-sm font-medium text-text-primary">Keine Einnahmen vorhanden</p>
                  <p class="text-sm text-text-muted">
                    Für {{ activeYear }} wurden noch keine Einnahmen erfasst.
                  </p>
                  <Button variant="primary" @click="router.push('/invoices/new')">
                    <PhFilePlus :size="15" class="mr-1" />
                    Rechnung erstellen
                  </Button>
                </div>
              </template>

              <div class="divide-y divide-border-subtle">
                <button
                  v-for="row in rows"
                  :key="row.key as string"
                  type="button"
                  class="w-full text-left px-4 py-3 transition-colors hover:bg-bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset"
                  :class="row.key === selectedKey ? 'bg-bg-hover' : ''"
                  @click="openDetail(row.key as string)"
                >
                  <InvoiceRowItem v-if="row.kind === 'invoice'" :row="row" />
                  <div v-else class="flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-text-primary truncate">
                        {{ (row.description as string) || 'Einnahme' }}
                      </p>
                      <p class="text-xs text-text-muted mt-1 tabular-nums">
                        {{ formatDate(row.date as string) }} · Direkte Einnahme
                      </p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-sm font-semibold tabular-nums text-text-primary">
                        {{ formatCurrency(row.amount as number) }}
                      </p>
                      <Badge variant="success" class="mt-1">Bezahlt</Badge>
                    </div>
                  </div>
                </button>
              </div>
            </RecordList>

            <div
              v-if="filteredEntries.length > 0"
              class="border-t border-border-subtle flex items-center gap-4 px-4 py-2.5 text-sm bg-bg-elevated shrink-0 mt-auto"
            >
              <span class="text-text-muted text-xs">{{ filteredEntries.length }} Einträge</span>
              <span v-if="paidSum > 0" class="flex items-center gap-1.5 ml-auto">
                <span class="text-text-muted text-xs">Bezahlt</span>
                <span class="font-medium tabular-nums text-text-primary">{{
                  formatCurrency(paidSum)
                }}</span>
              </span>
              <span v-else class="flex items-center gap-1.5 ml-auto">
                <span class="font-medium tabular-nums text-text-primary">{{
                  formatCurrency(totalSum)
                }}</span>
              </span>
            </div>
          </div>
        </template>

        <template #desktop-detail>
          <InvoiceDetailPanel
            v-if="selectedRow && selectedRow.kind === 'invoice'"
            :invoice="selectedRow"
            :projects="projects"
            @deleted="removeLocal($event)"
            @updated="handleInvoiceUpdated"
          />
          <RecordDetail
            v-else-if="selectedRow"
            :title="(selectedRow.description as string) || 'Einnahme'"
            eyebrow="Direkte Einnahme"
          >
            <template #actions>
              <Button variant="ghost" size="sm" @click="editStandaloneIncome(selectedRow)"
                >Bearbeiten</Button
              >
              <Button variant="ghost" size="sm" @click="deleteStandaloneIncome(selectedRow)"
                >Löschen</Button
              >
            </template>
            <div class="space-y-4">
              <div class="flex items-center gap-3">
                <span class="text-2xl font-bold tabular-nums text-text-primary">{{
                  formatCurrency(selectedRow.amount as number)
                }}</span>
                <Badge variant="success">Bezahlt</Badge>
                <span class="ml-auto text-xs text-text-muted tabular-nums">{{
                  formatDate(selectedRow.date as string)
                }}</span>
              </div>
              <p class="text-sm text-text-secondary">{{ selectedRow.account_name as string }}</p>
              <p
                v-if="selectedRow.notes"
                class="rounded-md border border-border-subtle bg-bg-surface p-3 text-sm text-text-secondary"
              >
                {{ selectedRow.notes as string }}
              </p>
              <Button
                v-if="selectedRow.file_path"
                variant="secondary"
                size="sm"
                @click="openStandaloneReceipt(selectedRow)"
              >
                Beleg öffnen
              </Button>
            </div>
          </RecordDetail>
        </template>

        <template #mobile-detail>
          <InvoiceDetailPanel
            v-if="selectedRow && selectedRow.kind === 'invoice'"
            :invoice="selectedRow"
            :projects="projects"
            show-back
            @close="isPanelOpen = false"
            @deleted="removeLocal($event)"
            @updated="handleInvoiceUpdated"
          />
          <RecordDetail
            v-else-if="selectedRow"
            :title="(selectedRow.description as string) || 'Einnahme'"
            eyebrow="Direkte Einnahme"
            show-back
            @back="isPanelOpen = false"
          >
            <template #actions>
              <Button variant="ghost" size="sm" @click="editStandaloneIncome(selectedRow)"
                >Bearbeiten</Button
              >
              <Button variant="ghost" size="sm" @click="deleteStandaloneIncome(selectedRow)"
                >Löschen</Button
              >
            </template>
            <div class="space-y-4">
              <div class="flex items-center gap-3">
                <span class="text-2xl font-bold tabular-nums text-text-primary">{{
                  formatCurrency(selectedRow.amount as number)
                }}</span>
                <Badge variant="success">Bezahlt</Badge>
                <span class="ml-auto text-xs text-text-muted tabular-nums">{{
                  formatDate(selectedRow.date as string)
                }}</span>
              </div>
              <p class="text-sm text-text-secondary">{{ selectedRow.account_name as string }}</p>
              <p
                v-if="selectedRow.notes"
                class="rounded-md border border-border-subtle bg-bg-surface p-3 text-sm text-text-secondary"
              >
                {{ selectedRow.notes as string }}
              </p>
              <Button
                v-if="selectedRow.file_path"
                variant="secondary"
                size="sm"
                @click="openStandaloneReceipt(selectedRow)"
              >
                Beleg öffnen
              </Button>
            </div>
          </RecordDetail>
        </template>
      </ResponsiveListDetail>
    </div>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { PhFilePlus, PhReceipt } from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useInvoices } from '../composables/useInvoices'
import { useMinWidth } from '../composables/useMinWidth'
import { useFeedback } from '../composables/useFeedback'
import type { Customer, Invoice, Project } from '../../../shared/types'
import { formatCurrency } from '../lib/formatters'
import { getEffectiveInvoiceStatus } from '../lib/invoice-status'
import DataTable from '../components/ui/DataTable.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/button/Button.vue'
import PageHeader from '../components/PageHeader.vue'
import SearchFilterBar from '../components/ui/SearchFilterBar.vue'
import InvoiceDetailPanel from '../components/invoices/InvoiceDetailPanel.vue'
import InvoiceRowItem from '../components/invoices/InvoiceRowItem.vue'
import ResponsiveListDetail from '../components/ui/ResponsiveListDetail.vue'
import type { Column } from '../components/ui/DataTable.vue'

const { invoices, loading, error, load, upsertLocal, removeLocal } = useInvoices(activeYear)
const router = useRouter()
const isWideDetail = useMinWidth(1440)
const { showError } = useFeedback()

const customers = ref<Customer[]>([])
const projects = ref<Project[]>([])

const activeFilter = ref<string>('all')
const searchQuery = ref('')

const selectedRow = ref<Record<string, unknown> | null>(null)
const isPanelOpen = ref(false)

const todayIso = new Date().toISOString().split('T')[0]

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

const getEffectiveStatus = (invoice: Invoice) => getEffectiveInvoiceStatus(invoice, todayIso)

const filteredInvoices = computed(() => {
  return invoices.value.filter((invoice) => {
    const effectiveStatus = getEffectiveStatus(invoice)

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
    const customerName = customerMap.value.get(invoice.customer_id)?.name.toLowerCase() || ''
    return (
      customerName.includes(query) ||
      invoice.number.toLowerCase().includes(query) ||
      (invoice.notes?.toLowerCase() || '').includes(query)
    )
  })
})

const hasFilters = computed(() => activeFilter.value !== 'all' || searchQuery.value !== '')

const tableData = computed(() =>
  filteredInvoices.value.map((invoice) => ({
    ...invoice,
    _customerName: customerMap.value.get(invoice.customer_id)?.name || 'Unbekannt',
    _projectName: invoice.project_id ? projectMap.value.get(invoice.project_id)?.name || null : null,
    _effectiveStatus: getEffectiveStatus(invoice),
  } as Record<string, unknown>))
)

const paidSum = computed(() =>
  filteredInvoices.value
    .filter((inv) => inv.status === 'paid')
    .reduce((sum, inv) => sum + inv.total, 0)
)

const loadDependencies = async () => {
  customers.value = await window.api.customers.list()
  projects.value = await window.api.settings.getActiveProjects()
}

onMounted(async () => {
  try {
    await loadDependencies()
  } catch (e) {
    showError(`Stammdaten konnten nicht geladen werden: ${e instanceof Error ? e.message : String(e)}`)
  }
})

const openDetail = (row: Record<string, unknown>) => {
  selectedRow.value = row
  if (!isWideDetail.value) {
    isPanelOpen.value = true
  }
}

watch([tableData, isWideDetail], ([rows, wide]) => {
  if (rows.length === 0) {
    selectedRow.value = null
    isPanelOpen.value = false
    return
  }

  const selectedId = selectedRow.value?.id as number | undefined
  const freshRow = typeof selectedId === 'number' ? rows.find((row) => row.id === selectedId) : undefined

  // Always re-point to the fresh row object by id so mutations (e.g. status
  // changes made from within the detail panel) are reflected immediately,
  // instead of keeping a stale reference around.
  selectedRow.value = freshRow ?? rows[0]

  if (wide) {
    isPanelOpen.value = false
  }
}, { immediate: true })

const resetFilters = () => {
  activeFilter.value = 'all'
  searchQuery.value = ''
}

const handleInvoiceUpdated = (row: Record<string, unknown>) => {
  upsertLocal(row as unknown as Invoice)
}

const columns: Column[] = [{ key: 'item', label: 'Rechnung' }]
</script>

<template>
  <div class="h-full w-full flex flex-col p-8 space-y-4">
    <PageHeader title="Rechnungen" :subtitle="`${activeYear}`">
      <template #actions>
        <Button variant="primary" @click="router.push('/invoices/new')">
          <PhFilePlus :size="15" class="mr-1" />
          Neue Rechnung
        </Button>
      </template>
    </PageHeader>

    <SearchFilterBar
      v-model="searchQuery"
      placeholder="Suche"
      :has-active-filters="hasFilters"
      :default-collapsed="true"
      @reset="resetFilters"
    >
      <template #filters>
        <select
          v-model="activeFilter"
          class="filter-select"
          :class="activeFilter !== 'all' ? 'filter-select--active' : ''"
        >
          <option value="all">Status</option>
          <option value="open">Offen</option>
          <option value="overdue">Überfällig</option>
          <option value="paid">Bezahlt</option>
          <option value="draft">Entwurf</option>
        </select>
      </template>
    </SearchFilterBar>

    <ResponsiveListDetail
      :is-wide="isWideDetail"
      :panel-open="isPanelOpen"
      panel-title="Rechnung"
      desktop-title="Rechnungsdetails"
      :has-selection="!!selectedRow"
      empty-text="Waehle eine Rechnung aus, um die Details zu sehen."
      @close-panel="isPanelOpen = false"
    >
      <template #list>
        <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col min-h-0">
          <div
            v-if="error"
            class="rounded-lg border border-danger/40 bg-danger-bg p-5 m-4"
          >
            <h2 class="text-sm font-semibold text-danger mb-1">Rechnungen konnten nicht geladen werden</h2>
            <p class="text-xs text-danger/70 mb-4 break-all">{{ error }}</p>
            <Button variant="secondary" size="sm" @click="load">Erneut versuchen</Button>
          </div>

          <EmptyState
            v-else-if="!loading && invoices.length === 0"
            :icon="PhReceipt"
            title="Keine Rechnungen vorhanden"
            :description="`Fuer ${activeYear} wurden noch keine Rechnungen erfasst.`"
          >
            <Button variant="primary" @click="router.push('/invoices/new')">
              <PhFilePlus :size="15" class="mr-1" />
              Rechnung erstellen
            </Button>
          </EmptyState>

          <EmptyState
            v-else-if="!loading && filteredInvoices.length === 0"
            :icon="PhReceipt"
            title="Keine Treffer"
            description="Die Filter liefern aktuell keine Rechnungen."
          >
            <Button variant="secondary" @click="resetFilters">Filter zuruecksetzen</Button>
          </EmptyState>

          <div v-else class="overflow-auto flex-1 flex flex-col">
            <DataTable
              :columns="columns"
              :data="tableData"
              :loading="loading"
              row-key="id"
              empty-text="Keine Rechnungen vorhanden."
              @row-click="openDetail"
            >
              <template #cell-item="{ row }">
                <InvoiceRowItem
                  :row="row as Record<string, unknown>"
                  :status-editable="true"
                  @updated="handleInvoiceUpdated"
                />
              </template>
            </DataTable>

            <div
              v-if="tableData.length > 0"
              class="border-t border-border-subtle flex items-center gap-4 px-4 py-2.5 text-sm bg-bg-elevated shrink-0 mt-auto"
            >
              <span class="text-text-muted text-xs">{{ filteredInvoices.length }} Rechnungen</span>
              <span v-if="paidSum > 0" class="flex items-center gap-1.5 ml-auto">
                <span class="text-text-muted text-xs">Bezahlt</span>
                <span class="font-medium tabular-nums text-text-primary">{{ formatCurrency(paidSum) }}</span>
              </span>
              <span v-else class="flex items-center gap-1.5 ml-auto">
                <span class="font-medium tabular-nums text-text-primary">{{ formatCurrency(filteredInvoices.reduce((s, i) => s + i.total, 0)) }}</span>
              </span>
            </div>
          </div>
        </div>
      </template>

      <template #desktop-detail>
        <InvoiceDetailPanel
          v-if="selectedRow"
          :invoice="selectedRow"
          :projects="projects"
          @deleted="removeLocal($event)"
          @updated="handleInvoiceUpdated"
        />
      </template>

      <template #mobile-detail>
        <InvoiceDetailPanel
          v-if="selectedRow"
          :invoice="selectedRow"
          :projects="projects"
          @close="isPanelOpen = false"
          @deleted="removeLocal($event)"
          @updated="handleInvoiceUpdated"
        />
      </template>
    </ResponsiveListDetail>
  </div>
</template>

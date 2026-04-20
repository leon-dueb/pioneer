<script setup lang="ts">
import { computed, onMounted, ref, watch, onBeforeUnmount } from 'vue'
import {
  PhPlus,
  PhReceipt,
  PhFolderOpen,
  PhPencil,
  PhPaperPlaneTilt,
  PhCurrencyCircleDollar,
  PhArrowCounterClockwise,
  PhProhibit,
  PhTrash,
  PhMagnifyingGlass,
  PhX,
} from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useInvoices } from '../composables/useInvoices'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import type { Account, Customer, Invoice, Project } from '../../../shared/types'
import { formatCurrency } from '../lib/formatters'
import DataTable from '../components/ui/DataTable.vue'
import Badge from '../components/ui/Badge.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/button/Button.vue'
import PageHeader from '../components/PageHeader.vue'
import IconButton from '../components/ui/IconButton.vue'
import SidePanel from '../components/ui/SidePanel.vue'
import InlineSelect from '../components/ui/InlineSelect.vue'
import InvoiceDetailPanel from '../components/invoices/InvoiceDetailPanel.vue'
import type { Column } from '../components/ui/DataTable.vue'
import type { InlineSelectOption } from '../components/ui/InlineSelect.vue'

const { invoices, loading, upsertLocal, removeLocal } = useInvoices(activeYear)
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()
const router = useRouter()

const customers = ref<Customer[]>([])
const accounts = ref<Account[]>([])
const projects = ref<Project[]>([])

const activeFilter = ref<string>('all')
const searchQuery = ref('')
const debouncedSearchQuery = ref('')
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

watch(searchQuery, (value) => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
  }

  searchDebounceTimer = setTimeout(() => {
    debouncedSearchQuery.value = value.trim().toLowerCase()
    searchDebounceTimer = null
  }, 140)
}, { immediate: true })

onBeforeUnmount(() => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
})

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

const getEffectiveStatus = (invoice: Invoice) => {
  if (invoice.status === 'sent' && invoice.due_date && invoice.due_date < todayIso) return 'overdue'
  return invoice.status
}

const filteredInvoices = computed(() => {
  return invoices.value.filter((invoice) => {
    const effectiveStatus =
      invoice.status === 'sent' && invoice.due_date && invoice.due_date < todayIso
        ? 'overdue'
        : invoice.status

    if (activeFilter.value === 'open') {
      if (effectiveStatus !== 'sent' && effectiveStatus !== 'overdue') return false
    } else if (activeFilter.value === 'overdue') {
      if (effectiveStatus !== 'overdue') return false
    } else if (activeFilter.value === 'paid') {
      if (effectiveStatus !== 'paid') return false
    } else if (activeFilter.value === 'draft') {
      if (effectiveStatus !== 'draft') return false
    }

    if (!debouncedSearchQuery.value) return true
    const query = debouncedSearchQuery.value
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
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  projects.value = await window.api.settings.getActiveProjects()
}

onMounted(loadDependencies)

const openEditPage = async (row: Record<string, unknown>) => {
  await router.push(`/invoices/${(row as any).id}/edit`)
}

const handleDeleteInvoice = async (id: number) => {
  const ok = await dialog.confirm({
    title: 'Rechnung löschen',
    message: 'Rechnung wirklich löschen?',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!ok) return
  await window.api.invoices.softDelete(id)
  removeLocal(id)
}

const markSent = async (invoice: Invoice) => {
  try {
    const updatedInvoice = await window.api.invoices.markSent(invoice.id)
    upsertLocal(updatedInvoice)
    showSuccess(`Rechnung ${invoice.number} wurde versendet.`)
  } catch (error) {
    showError(`Senden fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  }
}

const openPdf = async (invoice: Invoice) => {
  try {
    // Always regenerate so edits are reflected immediately
    const generated = await window.api.invoices.generatePdf(invoice.id)
    upsertLocal({ ...invoice, pdf_path: generated.pdf_path })
    await window.api.invoices.openPdf(generated.pdf_path)
  } catch (error) {
    showError(`PDF konnte nicht geöffnet werden: ${error instanceof Error ? error.message : String(error)}`)
  }
}

const cancelInvoice = async (invoice: Invoice) => {
  const ok = await dialog.confirm({
    title: 'Rechnung stornieren',
    message: `Rechnung ${invoice.number} stornieren?`,
    confirmText: 'Stornieren',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!ok) return
  const updatedInvoice = await window.api.invoices.cancel(invoice.id)
  upsertLocal(updatedInvoice)
  showInfo(`Rechnung ${invoice.number} wurde storniert.`)
}

const markPaidQuick = async (invoice: Invoice) => {
  const defaultAccount = accounts.value.find((a) => a.is_default) || accounts.value[0]
  if (!defaultAccount) {
    showError('Kein Konto konfiguriert. Bitte zuerst ein Konto in den Einstellungen anlegen.')
    return
  }
  const today = new Date().toISOString().split('T')[0]
  const result = await window.api.invoices.markPaid(invoice.id, {
    date: today,
    amount: invoice.total,
    account_name: defaultAccount.name,
    account_type: defaultAccount.type,
    notes: 'Schnellaktion',
  })
  upsertLocal(result.invoice)
  showSuccess(`Rechnung ${invoice.number} als bezahlt markiert.`)
}

const undoPayment = async (invoice: Invoice) => {
  const ok = await dialog.confirm({
    title: 'Zahlung rückgängig',
    message: `Zahlung für ${invoice.number} wirklich rückgängig machen?`,
    confirmText: 'Rückgängig',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!ok) return
  const updatedInvoice = await window.api.invoices.undoPayment(invoice.id)
  upsertLocal(updatedInvoice)
  showInfo(`Zahlung für ${invoice.number} wurde rückgängig gemacht.`)
}

const selectedRow = ref<Record<string, unknown> | null>(null)
const isPanelOpen = ref(false)

const openDetail = (row: Record<string, unknown>) => {
  selectedRow.value = row
  isPanelOpen.value = true
}

const allStatusOptions: Record<string, InlineSelectOption> = {
  draft:     { value: 'draft',     label: 'Entwurf',   variant: 'neutral' },
  sent:      { value: 'sent',      label: 'Offen',     variant: 'warning' },
  overdue:   { value: 'overdue',   label: 'Überfällig',variant: 'danger'  },
  paid:      { value: 'paid',      label: 'Bezahlt',   variant: 'success' },
  cancelled: { value: 'cancelled', label: 'Storniert', variant: 'neutral' },
}

function statusOptionsFor(effectiveStatus: string): InlineSelectOption[] {
  const nextMap: Record<string, string[]> = {
    draft:     ['sent', 'cancelled'],
    sent:      ['paid', 'cancelled'],
    overdue:   ['paid', 'cancelled'],
    paid:      [],
    cancelled: [],
  }
  const current = allStatusOptions[effectiveStatus] ?? allStatusOptions['draft']
  const next = (nextMap[effectiveStatus] ?? []).map((s) => allStatusOptions[s]).filter(Boolean)
  return [current, ...next]
}

async function handleStatusSelect(row: Record<string, unknown>, newStatus: string) {
  const invoice = row as unknown as Invoice
  const effectiveStatus = row._effectiveStatus as string
  if (newStatus === effectiveStatus) return

  if (newStatus === 'paid') {
    await markPaidQuick(invoice)
  } else if (newStatus === 'sent') {
    await markSent(invoice)
  } else if (newStatus === 'cancelled') {
    await cancelInvoice(invoice)
  }
}

const columns: Column[] = [
  { key: 'number',   label: 'Nummer' },
  { key: 'customer', label: 'Kunde' },
  { key: 'status',   label: 'Status' },
  { key: 'date',     label: 'Datum' },
  { key: 'due_date', label: 'Fällig' },
  { key: 'total',    label: 'Total', align: 'right' },
  { key: 'actions',  label: '' },
]
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-6xl mx-auto space-y-6">
    <PageHeader
      title="Rechnungen"
      :subtitle="`${activeYear}`"
    >
      <template #actions>
        <Button variant="secondary" @click="router.push({ path: '/buchung/rechnung/neu', query: { source: 'invoices' } })">
          Buchung erfassen
        </Button>
        <Button variant="primary" @click="router.push('/invoices/new')">
          <PhPlus :size="15" class="mr-1" />
          Neue Rechnung
        </Button>
      </template>
    </PageHeader>

    <!-- Search + filters -->
    <div class="space-y-2">
      <!-- Search -->
      <div class="relative">
        <PhMagnifyingGlass
          :size="15"
          class="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
        />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Rechnungen suchen — Kunde oder Nummer…"
          class="h-9 w-full rounded-lg pl-9 pr-9 text-sm bg-bg-surface border border-border focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent placeholder:text-text-muted transition-colors text-text-primary"
        />
        <button
          v-if="searchQuery"
          @click="searchQuery = ''"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors"
        >
          <PhX :size="14" />
        </button>
      </div>

      <!-- Filter chips -->
      <div class="flex items-center gap-2 flex-wrap">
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

        <button
          v-if="hasFilters"
          @click="activeFilter = 'all'; searchQuery = ''"
          class="flex items-center gap-1 h-8 px-2.5 text-sm rounded-lg text-text-muted hover:text-text-primary transition-colors"
        >
          <PhX :size="13" />
          Zurücksetzen
        </button>
      </div>
    </div>

    <!-- Table -->
    <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col min-h-0">
      <EmptyState
        v-if="!loading && invoices.length === 0"
        :icon="PhReceipt"
        title="Keine Rechnungen vorhanden"
        :description="`Für ${activeYear} wurden noch keine Rechnungen erfasst.`"
      >
        <Button variant="primary" @click="router.push('/invoices/new')">
          <PhPlus :size="15" class="mr-1" />
          Rechnung erstellen
        </Button>
      </EmptyState>

      <div
        v-else-if="!loading && filteredInvoices.length === 0"
        class="flex-1 flex items-center justify-center p-12"
      >
        <p class="text-sm text-text-muted">Keine Rechnungen für diesen Filter.</p>
      </div>

      <div v-else class="overflow-auto flex-1 flex flex-col">
        <DataTable
          :columns="columns"
          :data="tableData"
          :loading="loading"
          row-key="id"
          @row-click="openDetail"
        >
          <template #cell-number="{ row }">
            <div class="flex flex-col gap-0.5">
              <span class="text-sm font-medium text-text-primary tabular-nums">
                {{ row.number as string }}
              </span>
              <span v-if="row.description" class="text-xs text-text-muted truncate max-w-[160px]">
                {{ row.description as string }}
              </span>
            </div>
          </template>

          <template #cell-customer="{ row }">
            <div class="flex flex-col gap-0.5">
              <span class="text-sm text-text-primary">{{ row._customerName as string }}</span>
              <Badge v-if="row._projectName" variant="info">{{ row._projectName as string }}</Badge>
            </div>
          </template>

          <template #cell-status="{ row }">
            <InlineSelect
              :model-value="(row._effectiveStatus as string)"
              :options="statusOptionsFor(row._effectiveStatus as string)"
              :disabled="['paid','cancelled'].includes(row._effectiveStatus as string)"
              @update:model-value="(v) => handleStatusSelect(row, v)"
            />
          </template>

          <template #cell-date="{ row }">
            <span class="text-sm text-text-secondary tabular-nums">
              {{ (row.date as string) || '—' }}
            </span>
          </template>

          <template #cell-due_date="{ row }">
            <span
              class="text-sm tabular-nums"
              :class="
                (row._effectiveStatus as string) === 'overdue'
                  ? 'text-danger font-medium'
                  : 'text-text-secondary'
              "
            >
              {{ (row.due_date as string) || '—' }}
            </span>
          </template>

          <template #cell-total="{ row }">
            <span class="text-sm font-medium text-text-primary tabular-nums">
              {{ formatCurrency(row.total as number) }}
            </span>
          </template>

          <template #cell-actions="{ row }">
            <div class="flex items-center gap-0.5" @click.stop>
              <!-- Edit -->
              <IconButton
                :icon="PhPencil"
                label="Bearbeiten"
                @click="openEditPage(row)"
              />
              <!-- In Finder öffnen (regeneriert PDF automatisch) -->
              <IconButton
                v-if="(row as any).status !== 'draft'"
                :icon="PhFolderOpen"
                label="PDF in Finder öffnen"
                @click="openPdf(row as unknown as Invoice)"
              />
              <!-- Senden -->
              <IconButton
                v-if="(row as any).status === 'draft'"
                :icon="PhPaperPlaneTilt"
                label="Als gesendet markieren"
                variant="primary"
                @click="markSent(row as unknown as Invoice)"
              />
              <!-- Bezahlt -->
              <IconButton
                v-if="(row as any).status === 'sent' || (row as any)._effectiveStatus === 'overdue'"
                :icon="PhCurrencyCircleDollar"
                label="Als bezahlt markieren"
                variant="primary"
                @click="markPaidQuick(row as unknown as Invoice)"
              />
              <!-- Zahlung rückgängig -->
              <IconButton
                v-if="(row as any).status === 'paid'"
                :icon="PhArrowCounterClockwise"
                label="Zahlung rückgängig"
                @click="undoPayment(row as unknown as Invoice)"
              />
              <!-- Stornieren -->
              <IconButton
                v-if="(row as any).status === 'draft' || (row as any).status === 'sent'"
                :icon="PhProhibit"
                label="Stornieren"
                variant="danger"
                @click="cancelInvoice(row as unknown as Invoice)"
              />
              <!-- Löschen -->
              <IconButton
                v-if="(row as any).status === 'draft' || (row as any).status === 'cancelled'"
                :icon="PhTrash"
                label="Löschen"
                variant="danger"
                @click="handleDeleteInvoice((row as any).id)"
              />
            </div>
          </template>
        </DataTable>

        <!-- Sum footer -->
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
            <span class="tabular-nums text-text-primary font-medium">{{ formatCurrency(filteredInvoices.reduce((s, i) => s + i.total, 0)) }}</span>
          </span>
        </div>
      </div>
    </div>

    <!-- Detail Panel -->
    <SidePanel
      :open="isPanelOpen"
      title="Rechnung"
      @close="isPanelOpen = false"
    >
      <InvoiceDetailPanel
        v-if="selectedRow"
        :invoice="selectedRow"
        @close="isPanelOpen = false"
      />
    </SidePanel>
  </div>
</template>

<style scoped>
.filter-select {
  height: 32px;
  padding: 0 28px 0 10px;
  font-size: 0.8125rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background-color: var(--bg-surface);
  color: var(--text-secondary);
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b6b6b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
  background-position: right 6px center;
  background-repeat: no-repeat;
  background-size: 14px;
  transition: border-color 0.1s, color 0.1s, background-color 0.1s;
  outline: none;
}
.filter-select:hover { border-color: var(--border-strong, var(--border)); color: var(--text-primary); }
.filter-select:focus { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.filter-select--active {
  border-color: var(--accent);
  background-color: var(--accent-bg);
  color: var(--accent);
  background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%235271ff' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
}
</style>

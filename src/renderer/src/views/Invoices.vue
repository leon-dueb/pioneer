<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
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
} from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useInvoices } from '../composables/useInvoices'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import type { Account, Customer, Invoice, Project } from '../../../shared/types'
import {
  formatCurrency,
  formatDate,
  invoiceStatusLabel,
  invoiceStatusVariant,
} from '../lib/formatters'
import DataTable from '../components/ui/DataTable.vue'
import Badge from '../components/ui/Badge.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/button/Button.vue'
import PageHeader from '../components/PageHeader.vue'
import IconButton from '../components/ui/IconButton.vue'
import type { Column } from '../components/ui/DataTable.vue'

const { invoices, loading, load } = useInvoices(activeYear)
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()
const router = useRouter()

const customers = ref<Customer[]>([])
const accounts = ref<Account[]>([])
const projects = ref<Project[]>([])

const activeFilter = ref<string>('all')
const searchQuery = ref('')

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
  const today = new Date().toISOString().split('T')[0]
  if (invoice.status === 'sent' && invoice.due_date && invoice.due_date < today) return 'overdue'
  return invoice.status
}

const filteredInvoices = computed(() => {
  const today = new Date().toISOString().split('T')[0]
  return invoices.value.filter((invoice) => {
    const effectiveStatus =
      invoice.status === 'sent' && invoice.due_date && invoice.due_date < today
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

    if (!searchQuery.value) return true
    const query = searchQuery.value.toLowerCase()
    const customerName = customerMap.value.get(invoice.customer_id)?.name.toLowerCase() || ''
    return (
      customerName.includes(query) ||
      invoice.number.toLowerCase().includes(query) ||
      (invoice.notes?.toLowerCase() || '').includes(query)
    )
  })
})

const tabCounts = computed(() => {
  const today = new Date().toISOString().split('T')[0]
  let open = 0, overdue = 0, paid = 0, draft = 0
  for (const inv of invoices.value) {
    const s = inv.status === 'sent' && inv.due_date && inv.due_date < today ? 'overdue' : inv.status
    if (s === 'sent' || s === 'overdue') open++
    if (s === 'overdue') overdue++
    if (s === 'paid') paid++
    if (s === 'draft') draft++
  }
  return { all: invoices.value.length, open, overdue, paid, draft }
})

const tabs = computed(() => [
  { value: 'all',     label: 'Alle',       count: tabCounts.value.all },
  { value: 'open',    label: 'Offen',      count: tabCounts.value.open },
  { value: 'overdue', label: 'Überfällig', count: tabCounts.value.overdue },
  { value: 'paid',    label: 'Bezahlt',    count: tabCounts.value.paid },
  { value: 'draft',   label: 'Entwurf',   count: tabCounts.value.draft },
])

const tableData = computed(() =>
  filteredInvoices.value.map((invoice) => ({
    ...invoice,
    _customerName: customerMap.value.get(invoice.customer_id)?.name || 'Unbekannt',
    _projectName: invoice.project_id ? projectMap.value.get(invoice.project_id)?.name || null : null,
    _effectiveStatus: getEffectiveStatus(invoice),
  } as Record<string, unknown>))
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
  await load()
}

const markSent = async (invoice: Invoice) => {
  try {
    await window.api.invoices.markSent(invoice.id)
    await load()
    showSuccess(`Rechnung ${invoice.number} wurde versendet.`)
  } catch (error) {
    showError(`Senden fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  }
}

const openPdf = async (invoice: Invoice) => {
  try {
    // Always regenerate so edits are reflected immediately
    const generated = await window.api.invoices.generatePdf(invoice.id)
    await window.api.invoices.openPdf(generated.pdf_path)
    await load()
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
  await window.api.invoices.cancel(invoice.id)
  await load()
  showInfo(`Rechnung ${invoice.number} wurde storniert.`)
}

const markPaidQuick = async (invoice: Invoice) => {
  const defaultAccount = accounts.value.find((a) => a.is_default) || accounts.value[0]
  if (!defaultAccount) {
    showError('Kein Konto konfiguriert. Bitte zuerst ein Konto in den Einstellungen anlegen.')
    return
  }
  const today = new Date().toISOString().split('T')[0]
  await window.api.invoices.markPaid(invoice.id, {
    date: today,
    amount: invoice.total,
    account_name: defaultAccount.name,
    account_type: defaultAccount.type,
    notes: 'Schnellaktion',
  })
  await load()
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
  await window.api.invoices.undoPayment(invoice.id)
  await load()
  showInfo(`Zahlung für ${invoice.number} wurde rückgängig gemacht.`)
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
  <div class="h-full flex flex-col p-6 pb-20 max-w-7xl mx-auto space-y-5">
    <PageHeader
      title="Rechnungen"
      :subtitle="`Ausgangsrechnungen an Kunden — ${activeYear}`"
    >
      <template #actions>
        <Button variant="primary" @click="router.push('/invoices/new')">
          <PhPlus :size="15" class="mr-1" />
          Neue Rechnung
        </Button>
      </template>
    </PageHeader>

    <!-- Filter tabs + Search -->
    <div class="flex flex-col sm:flex-row sm:items-center gap-3">
      <!-- Tabs -->
      <div class="flex items-center border-b border-border -mb-px">
        <button
          v-for="tab in tabs"
          :key="tab.value"
          @click="activeFilter = tab.value"
          class="flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap"
          :class="
            activeFilter === tab.value
              ? 'border-accent text-accent'
              : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border-strong'
          "
        >
          {{ tab.label }}
          <span
            v-if="tab.count > 0"
            class="text-xs px-1.5 py-0.5 rounded-full font-normal"
            :class="activeFilter === tab.value ? 'bg-accent-bg text-accent' : 'bg-bg-hover text-text-muted'"
          >
            {{ tab.count }}
          </span>
        </button>
      </div>

      <!-- Search -->
      <div class="relative sm:ml-auto sm:w-64">
        <PhMagnifyingGlass
          :size="14"
          class="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
        />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Suche…"
          class="h-9 w-full rounded-lg pl-9 pr-3 text-sm bg-[var(--input-bg)] text-text-primary border border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent placeholder:text-text-muted"
        />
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

      <div v-else class="overflow-auto flex-1">
        <DataTable
          :columns="columns"
          :data="tableData"
          :loading="loading"
          row-key="id"
          @row-click="openEditPage"
        >
          <template #cell-number="{ row }">
            <span class="text-sm font-medium text-text-primary tabular-nums">
              {{ row.number as string }}
            </span>
          </template>

          <template #cell-customer="{ row }">
            <div class="flex flex-col gap-0.5">
              <span class="text-sm text-text-primary">{{ row._customerName as string }}</span>
              <Badge v-if="row._projectName" variant="info">{{ row._projectName as string }}</Badge>
            </div>
          </template>

          <template #cell-status="{ row }">
            <Badge :variant="invoiceStatusVariant[row._effectiveStatus as string] || 'neutral'">
              {{ invoiceStatusLabel[row._effectiveStatus as string] || (row._effectiveStatus as string) }}
            </Badge>
          </template>

          <template #cell-date="{ row }">
            <span class="text-sm text-text-secondary tabular-nums">
              {{ formatDate(row.date as string) }}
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
              {{ formatDate(row.due_date as string | null | undefined) }}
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
      </div>
    </div>

  </div>
</template>

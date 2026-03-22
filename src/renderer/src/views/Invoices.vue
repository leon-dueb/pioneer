<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Plus, FileText } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useInvoices } from '../composables/useInvoices'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import type { Account, Customer, Invoice, InvoiceItem, Project } from '../../../shared/types'
import {
  formatCurrency,
  formatDate,
  invoiceStatusLabel,
  invoiceStatusVariant,
} from '../lib/formatters'
import InvoiceDialog from '../components/invoices/InvoiceDialog.vue'
import PaymentDialog from '../components/invoices/PaymentDialog.vue'
import DataTable from '../components/ui/DataTable.vue'
import Badge from '../components/ui/Badge.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/button/Button.vue'
import Select from '../components/ui/Select.vue'
import type { Column } from '../components/ui/DataTable.vue'

type InvoiceFormItem = {
  id?: number
  description: string
  quantity: number
  unit: string
  unit_price: number
}

const { invoices, loading, load } = useInvoices(activeYear)
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()
const route = useRoute()
const router = useRouter()

const customers = ref<Customer[]>([])
const accounts = ref<Account[]>([])
const projects = ref<Project[]>([])

const filterStatus = ref<string>('')
const searchQuery = ref('')

const isDialogOpen = ref(false)
const editingInvoice = ref<Invoice | null>(null)
const editingItems = ref<InvoiceItem[]>([])

const isPaymentDialogOpen = ref(false)
const payingInvoice = ref<Invoice | null>(null)
const preview = ref<{ invoiceNumber: string; dataUrl: string } | null>(null)

const customerMap = computed(() => {
  const map = new Map<number, Customer>()
  for (const customer of customers.value) map.set(customer.id, customer)
  return map
})

const projectMap = computed(() => {
  const map = new Map<string, Project>()
  for (const project of projects.value) map.set(project.id, project)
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
    if (filterStatus.value && effectiveStatus !== filterStatus.value) return false
    if (!searchQuery.value) return true
    const query = searchQuery.value.toLowerCase()
    const customerName = customerMap.value.get(invoice.customer_id)?.name.toLowerCase() || ''
    const invoiceNumber = invoice.number.toLowerCase()
    const notes = invoice.notes?.toLowerCase() || ''
    return customerName.includes(query) || invoiceNumber.includes(query) || notes.includes(query)
  })
})

const tableData = computed(() =>
  filteredInvoices.value.map((invoice) => ({
    ...invoice,
    _customerName:
      customerMap.value.get(invoice.customer_id)?.name || 'Unbekannter Kunde',
    _projectName: invoice.project_id
      ? projectMap.value.get(invoice.project_id)?.name || null
      : null,
    _effectiveStatus: getEffectiveStatus(invoice),
  } as Record<string, unknown>))
)

const loadDependencies = async () => {
  customers.value = await window.api.customers.list()
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  projects.value = await window.api.settings.getActiveProjects()
}

onMounted(async () => {
  await loadDependencies()

  if (route.query.create === '1') {
    openCreateDialog()
    const nextQuery = { ...route.query }
    delete nextQuery.create
    await router.replace({ path: route.path, query: nextQuery })
  }
})

const openCreateDialog = () => {
  editingInvoice.value = null
  editingItems.value = []
  isDialogOpen.value = true
}

const openEditDialog = async (row: Record<string, unknown>) => {
  const invoice = row as unknown as Invoice
  editingInvoice.value = invoice
  editingItems.value = await window.api.invoiceItems.list(invoice.id)
  isDialogOpen.value = true
}

const closeEditDialog = () => {
  isDialogOpen.value = false
  editingInvoice.value = null
  editingItems.value = []
}

const syncInvoiceItems = async (invoiceId: number, nextItems: InvoiceFormItem[]) => {
  const existing = await window.api.invoiceItems.list(invoiceId)
  const nextById = new Map<number, InvoiceFormItem>()
  for (const item of nextItems) {
    if (item.id) nextById.set(item.id, item)
  }
  for (const current of existing) {
    if (!nextById.has(current.id)) await window.api.invoiceItems.softDelete(current.id)
  }
  for (const item of nextItems) {
    const payload = {
      invoice_id: invoiceId,
      description: item.description,
      quantity: Number(item.quantity),
      unit: item.unit || null,
      unit_price: Number(item.unit_price),
    }
    if (item.id) {
      await window.api.invoiceItems.update(item.id, payload)
    } else {
      await window.api.invoiceItems.create(payload)
    }
  }
}

const handleSaveInvoice = async (payload: {
  invoice: {
    id?: number
    customer_id: number
    date: string
    due_date: string | null
    notes: string | null
    project_id: string | null
    currency: string
  }
  items: InvoiceFormItem[]
}) => {
  const cleanItems = payload.items.filter((item) => item.description.trim().length > 0)
  let invoiceId: number

  if (payload.invoice.id) {
    const updated = await window.api.invoices.update(payload.invoice.id, {
      customer_id: payload.invoice.customer_id,
      date: payload.invoice.date,
      due_date: payload.invoice.due_date,
      notes: payload.invoice.notes,
      project_id: payload.invoice.project_id,
      currency: payload.invoice.currency,
    })
    invoiceId = updated.id
  } else {
    const created = await window.api.invoices.create({
      number: '',
      customer_id: payload.invoice.customer_id,
      date: payload.invoice.date,
      due_date: payload.invoice.due_date,
      status: 'draft',
      total: 0,
      currency: payload.invoice.currency,
      notes: payload.invoice.notes,
      pdf_path: null,
      project_id: payload.invoice.project_id,
    })
    invoiceId = created.id
  }

  await syncInvoiceItems(invoiceId, cleanItems)
  closeEditDialog()
  await load()
}

const handleDeleteInvoice = async (id: number) => {
  const shouldDelete = await dialog.confirm({
    title: 'Rechnung löschen',
    message: 'Rechnung wirklich löschen? Diese Aktion setzt nur deleted_at.',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!shouldDelete) return
  await window.api.invoices.softDelete(id)
  closeEditDialog()
  await load()
}

const markSent = async (invoice: Invoice) => {
  try {
    await window.api.invoices.markSent(invoice.id)
    await load()
    showSuccess(`Rechnung ${invoice.number} wurde versendet und PDF erstellt.`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Rechnung konnte nicht gesendet werden: ${message}`)
  }
}

const regeneratePdf = async (invoice: Invoice) => {
  try {
    const result = await window.api.invoices.generatePdf(invoice.id)
    await load()
    showSuccess(`PDF erstellt: ${result.pdf_path}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`PDF konnte nicht erstellt werden: ${message}`)
  }
}

const openPdf = async (invoice: Invoice) => {
  try {
    if (!invoice.pdf_path) {
      const generated = await window.api.invoices.generatePdf(invoice.id)
      await window.api.invoices.openPdf(generated.pdf_path)
      await load()
      showInfo(`PDF in Finder geöffnet: ${generated.pdf_path}`)
      return
    }
    await window.api.invoices.openPdf(invoice.pdf_path)
    showInfo(`PDF in Finder geöffnet: ${invoice.pdf_path}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`PDF konnte nicht geöffnet werden: ${message}`)
  }
}

const previewPdf = async (invoice: Invoice) => {
  try {
    const result = await window.api.invoices.getPdfPreview(invoice.id)
    preview.value = { invoiceNumber: invoice.number, dataUrl: result.dataUrl }
    await load()
    showSuccess(`Vorschau geladen: ${result.pdf_path}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`PDF-Vorschau konnte nicht geladen werden: ${message}`)
  }
}

const cancelInvoice = async (invoice: Invoice) => {
  const shouldCancel = await dialog.confirm({
    title: 'Rechnung stornieren',
    message: `Rechnung ${invoice.number} stornieren?`,
    confirmText: 'Stornieren',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!shouldCancel) return
  await window.api.invoices.cancel(invoice.id)
  await load()
  showInfo(`Rechnung ${invoice.number} wurde storniert.`)
}

const openPaymentDialog = (invoice: Invoice) => {
  payingInvoice.value = invoice
  isPaymentDialogOpen.value = true
}

const closePaymentDialog = () => {
  isPaymentDialogOpen.value = false
  payingInvoice.value = null
}

const handleMarkPaid = async (payload: {
  date: string
  amount: number
  account_name: string
  account_type: 'business' | 'private'
  notes?: string | null
}) => {
  if (!payingInvoice.value) return
  await window.api.invoices.markPaid(payingInvoice.value.id, payload)
  const invoiceNumber = payingInvoice.value.number
  closePaymentDialog()
  await load()
  showSuccess(`Rechnung ${invoiceNumber} wurde als bezahlt markiert.`)
}

const undoPayment = async (invoice: Invoice) => {
  const shouldUndo = await dialog.confirm({
    title: 'Zahlung rückgängig',
    message: `Zahlung für ${invoice.number} wirklich rückgängig machen?`,
    confirmText: 'Rückgängig machen',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!shouldUndo) return
  await window.api.invoices.undoPayment(invoice.id)
  await load()
  showInfo(`Zahlung fuer ${invoice.number} wurde rueckgaengig gemacht.`)
}

const columns: Column[] = [
  { key: 'number', label: 'Nummer' },
  { key: 'customer', label: 'Kunde' },
  { key: 'status', label: 'Status' },
  { key: 'date', label: 'Datum' },
  { key: 'due_date', label: 'Fällig' },
  { key: 'total', label: 'Total', align: 'right' },
  { key: 'actions', label: 'Aktionen' },
]
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-7xl mx-auto space-y-6">
    <!-- Page Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text-primary">Rechnungen</h1>
        <p class="text-sm text-text-secondary mt-1">Rechnungen für das Jahr {{ activeYear }}</p>
      </div>
      <Button variant="primary" @click="openCreateDialog">
        <Plus class="w-4 h-4" aria-hidden="true" />
        Rechnung erstellen
      </Button>
    </div>

    <!-- Inline Filter Bar -->
    <div class="flex flex-wrap items-center gap-3">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="Suche nach Nummer, Kunde oder Notiz…"
        class="h-9 flex-1 min-w-[200px] rounded-md px-3 text-sm bg-[var(--input-bg)] text-text-primary border border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 placeholder:text-text-muted transition-colors duration-100"
      />
      <Select v-model="filterStatus" class="w-36">
        <option value="">Alle Stati</option>
        <option value="draft">Entwurf</option>
        <option value="sent">Versendet</option>
        <option value="overdue">Überfällig</option>
        <option value="paid">Bezahlt</option>
        <option value="cancelled">Storniert</option>
      </Select>
    </div>

    <!-- Table area -->
    <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col">
      <EmptyState
        v-if="!loading && invoices.length === 0"
        :icon="FileText"
        title="Keine Rechnungen vorhanden"
        :description="`Für das Jahr ${activeYear} wurden noch keine Rechnungen erfasst.`"
      >
        <Button variant="primary" @click="openCreateDialog">
          <Plus class="w-4 h-4" aria-hidden="true" />
          Rechnung erstellen
        </Button>
      </EmptyState>

      <div
        v-else-if="!loading && filteredInvoices.length === 0"
        class="flex-1 flex items-center justify-center p-12"
      >
        <p class="text-sm text-text-muted">Keine Rechnungen für die aktuellen Filter.</p>
      </div>

      <div v-else class="overflow-auto flex-1">
        <DataTable
          :columns="columns"
          :data="tableData"
          :loading="loading"
          row-key="id"
          @row-click="openEditDialog"
        >
          <template #cell-number="{ row }">
            <span class="text-sm font-medium text-text-primary tabular-nums">
              {{ row.number as string }}
            </span>
          </template>

          <template #cell-customer="{ row }">
            <div class="flex flex-col gap-0.5">
              <span class="text-sm text-text-primary">{{ row._customerName as string }}</span>
              <Badge v-if="row._projectName" variant="info">
                {{ row._projectName as string }}
              </Badge>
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
            <span class="text-sm text-text-secondary tabular-nums">
              {{ formatDate(row.due_date as string | null | undefined) }}
            </span>
          </template>

          <template #cell-total="{ row }">
            <span class="text-sm font-medium text-text-primary tabular-nums">
              {{ formatCurrency(row.total as number) }}
            </span>
          </template>

          <template #cell-actions="{ row }">
            <div class="flex flex-wrap gap-1.5" @click.stop>
              <Button size="sm" variant="secondary" @click="openEditDialog(row)">Öffnen</Button>

              <Button
                v-if="(row as any).status !== 'draft'"
                size="sm"
                variant="ghost"
                @click="regeneratePdf(row as unknown as Invoice)"
              >
                PDF erzeugen
              </Button>

              <Button
                v-if="(row as any).status !== 'draft'"
                size="sm"
                variant="ghost"
                @click="openPdf(row as unknown as Invoice)"
              >
                PDF öffnen
              </Button>

              <Button
                v-if="(row as any).status !== 'draft'"
                size="sm"
                variant="ghost"
                @click="previewPdf(row as unknown as Invoice)"
              >
                Vorschau
              </Button>

              <Button
                v-if="(row as any).status === 'draft'"
                size="sm"
                variant="primary"
                @click="markSent(row as unknown as Invoice)"
              >
                Senden
              </Button>

              <Button
                v-if="(row as any).status === 'sent' || (row as any)._effectiveStatus === 'overdue'"
                size="sm"
                variant="secondary"
                @click="openPaymentDialog(row as unknown as Invoice)"
              >
                Als bezahlt
              </Button>

              <Button
                v-if="(row as any).status === 'paid'"
                size="sm"
                variant="ghost"
                @click="undoPayment(row as unknown as Invoice)"
              >
                Zahlung rückgängig
              </Button>

              <Button
                v-if="(row as any).status === 'draft' || (row as any).status === 'sent'"
                size="sm"
                variant="ghost"
                @click="cancelInvoice(row as unknown as Invoice)"
              >
                Stornieren
              </Button>

              <Button
                v-if="(row as any).status === 'draft' || (row as any).status === 'cancelled'"
                size="sm"
                variant="danger"
                @click="handleDeleteInvoice((row as any).id)"
              >
                Löschen
              </Button>
            </div>
          </template>
        </DataTable>
      </div>
    </div>

    <InvoiceDialog
      v-if="isDialogOpen"
      :invoice="editingInvoice"
      :customers="customers"
      :projects="projects"
      :items="editingItems"
      @close="closeEditDialog"
      @save="handleSaveInvoice"
      @delete="handleDeleteInvoice"
    />

    <PaymentDialog
      v-if="isPaymentDialogOpen && payingInvoice"
      :invoice="payingInvoice"
      :accounts="accounts"
      @close="closePaymentDialog"
      @save="handleMarkPaid"
    />

    <!-- PDF Preview Modal -->
    <div
      v-if="preview"
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      style="background: rgba(0,0,0,0.6); backdrop-filter: blur(2px);"
      @click.self="preview = null"
    >
      <div
        class="w-full max-w-6xl h-[88vh] bg-bg-elevated border border-border rounded-xl overflow-hidden flex flex-col"
      >
        <div class="px-5 py-3 border-b border-border flex items-center justify-between shrink-0">
          <span class="text-sm text-text-secondary">PDF Vorschau: {{ preview.invoiceNumber }}</span>
          <Button variant="ghost" size="sm" @click="preview = null">Schliessen</Button>
        </div>
        <iframe :src="preview.dataUrl" class="w-full flex-1 bg-white" title="PDF Vorschau" />
      </div>
    </div>
  </div>
</template>

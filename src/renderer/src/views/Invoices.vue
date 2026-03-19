<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Plus, FileText } from 'lucide-vue-next'
import { activeYear } from '../composables/useAppState'
import { useInvoices } from '../composables/useInvoices'
import type { Account, Customer, Invoice, InvoiceItem, Project } from '../../../shared/types'
import InvoiceDialog from '../components/invoices/InvoiceDialog.vue'
import PaymentDialog from '../components/invoices/PaymentDialog.vue'

type InvoiceFormItem = {
  id?: number
  description: string
  quantity: number
  unit: string
  unit_price: number
}

const { invoices, loading, load } = useInvoices(activeYear)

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
const feedback = ref<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)
const preview = ref<{ invoiceNumber: string; dataUrl: string } | null>(null)

const setFeedback = (type: 'success' | 'error' | 'info', message: string) => {
  feedback.value = { type, message }
}

const customerMap = computed(() => {
  const map = new Map<number, Customer>()
  for (const customer of customers.value) {
    map.set(customer.id, customer)
  }
  return map
})

const projectMap = computed(() => {
  const map = new Map<string, Project>()
  for (const project of projects.value) {
    map.set(project.id, project)
  }
  return map
})

const filteredInvoices = computed(() => {
  const today = new Date().toISOString().split('T')[0]

  return invoices.value.filter((invoice) => {
    const effectiveStatus =
      invoice.status === 'sent' && invoice.due_date && invoice.due_date < today ? 'overdue' : invoice.status

    if (filterStatus.value && effectiveStatus !== filterStatus.value) {
      return false
    }

    if (!searchQuery.value) {
      return true
    }

    const query = searchQuery.value.toLowerCase()
    const customerName = customerMap.value.get(invoice.customer_id)?.name.toLowerCase() || ''
    const invoiceNumber = invoice.number.toLowerCase()
    const notes = invoice.notes?.toLowerCase() || ''

    return (
      customerName.includes(query) || invoiceNumber.includes(query) || notes.includes(query)
    )
  })
})

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF'
  }).format(amount)
}

const formatDate = (value: string | null) => {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('de-CH')
}

const getEffectiveStatus = (invoice: Invoice) => {
  const today = new Date().toISOString().split('T')[0]
  if (invoice.status === 'sent' && invoice.due_date && invoice.due_date < today) {
    return 'overdue'
  }
  return invoice.status
}

const getStatusLabel = (invoice: Invoice) => {
  const effective = getEffectiveStatus(invoice)
  const labels: Record<string, string> = {
    draft: 'Entwurf',
    sent: 'Versendet',
    overdue: 'Überfällig',
    paid: 'Bezahlt',
    cancelled: 'Storniert'
  }
  return labels[effective] || invoice.status
}

const getStatusClass = (invoice: Invoice) => {
  const effective = getEffectiveStatus(invoice)
  const classes: Record<string, string> = {
    draft: 'bg-neutral-700/30 text-neutral-300 border-neutral-700',
    sent: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    overdue: 'bg-red-500/10 text-red-400 border-red-500/30',
    paid: 'bg-green-500/10 text-green-400 border-green-500/30',
    cancelled: 'bg-neutral-500/10 text-neutral-400 border-neutral-500/30 line-through'
  }
  return classes[effective] || classes.draft
}

const loadDependencies = async () => {
  customers.value = await window.api.customers.list()
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  projects.value = await window.api.settings.getProjects()
}

onMounted(async () => {
  await loadDependencies()
})

const openCreateDialog = () => {
  editingInvoice.value = null
  editingItems.value = []
  isDialogOpen.value = true
}

const openEditDialog = async (invoice: Invoice) => {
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
    if (item.id) {
      nextById.set(item.id, item)
    }
  }

  for (const current of existing) {
    if (!nextById.has(current.id)) {
      await window.api.invoiceItems.softDelete(current.id)
    }
  }

  for (const item of nextItems) {
    const payload = {
      invoice_id: invoiceId,
      description: item.description,
      quantity: Number(item.quantity),
      unit: item.unit || null,
      unit_price: Number(item.unit_price)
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
      currency: payload.invoice.currency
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
      project_id: payload.invoice.project_id
    })
    invoiceId = created.id
  }

  await syncInvoiceItems(invoiceId, cleanItems)
  closeEditDialog()
  await load()
}

const handleDeleteInvoice = async (id: number) => {
  if (!confirm('Rechnung wirklich löschen? Diese Aktion setzt nur deleted_at.')) {
    return
  }

  await window.api.invoices.softDelete(id)
  closeEditDialog()
  await load()
}

const markSent = async (invoice: Invoice) => {
  try {
    await window.api.invoices.markSent(invoice.id)
    await load()
    setFeedback('success', `Rechnung ${invoice.number} wurde versendet und PDF erstellt.`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    setFeedback('error', `Rechnung konnte nicht gesendet werden: ${message}`)
  }
}

const regeneratePdf = async (invoice: Invoice) => {
  try {
    const result = await window.api.invoices.generatePdf(invoice.id)
    await load()
    setFeedback('success', `PDF erstellt: ${result.pdf_path}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    setFeedback('error', `PDF konnte nicht erstellt werden: ${message}`)
  }
}

const openPdf = async (invoice: Invoice) => {
  try {
    if (!invoice.pdf_path) {
      const generated = await window.api.invoices.generatePdf(invoice.id)
      await window.api.invoices.openPdf(generated.pdf_path)
      await load()
      setFeedback('info', `PDF in Finder geoeffnet: ${generated.pdf_path}`)
      return
    }

    await window.api.invoices.openPdf(invoice.pdf_path)
    setFeedback('info', `PDF in Finder geoeffnet: ${invoice.pdf_path}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    setFeedback('error', `PDF konnte nicht geoeffnet werden: ${message}`)
  }
}

const previewPdf = async (invoice: Invoice) => {
  try {
    const result = await window.api.invoices.getPdfPreview(invoice.id)
    preview.value = {
      invoiceNumber: invoice.number,
      dataUrl: result.dataUrl
    }
    await load()
    setFeedback('success', `Vorschau geladen: ${result.pdf_path}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    setFeedback('error', `PDF-Vorschau konnte nicht geladen werden: ${message}`)
  }
}

const cancelInvoice = async (invoice: Invoice) => {
  if (!confirm(`Rechnung ${invoice.number} stornieren?`)) {
    return
  }
  await window.api.invoices.cancel(invoice.id)
  await load()
  setFeedback('info', `Rechnung ${invoice.number} wurde storniert.`)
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
  closePaymentDialog()
  await load()
  setFeedback('success', `Rechnung ${payingInvoice.value.number} wurde als bezahlt markiert.`)
}

const undoPayment = async (invoice: Invoice) => {
  if (!confirm(`Zahlung für ${invoice.number} wirklich rückgängig machen?`)) {
    return
  }
  await window.api.invoices.undoPayment(invoice.id)
  await load()
  setFeedback('info', `Zahlung fuer ${invoice.number} wurde rueckgaengig gemacht.`)
}
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-7xl mx-auto space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold mb-2">Rechnungen</h1>
        <p class="text-neutral-400">Rechnungen für das Jahr {{ activeYear }}</p>
      </div>

      <button
        @click="openCreateDialog"
        class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2"
      >
        <Plus class="w-5 h-5" />
        Rechnung erstellen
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

    <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-col md:flex-row gap-4">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="Suche nach Rechnungsnummer, Kunde oder Notiz"
        class="flex-1 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
      />

      <select
        v-model="filterStatus"
        class="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
      >
        <option value="">Alle Stati</option>
        <option value="draft">Entwurf</option>
        <option value="sent">Versendet</option>
        <option value="overdue">Überfällig</option>
        <option value="paid">Bezahlt</option>
        <option value="cancelled">Storniert</option>
      </select>
    </div>

    <div class="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden flex-1 flex flex-col">
      <div v-if="loading" class="flex-1 flex items-center justify-center p-12">
        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
      </div>

      <div v-else-if="invoices.length === 0" class="flex-1 flex flex-col items-center justify-center p-12 text-center">
        <FileText class="w-16 h-16 text-neutral-800 mb-4" />
        <h3 class="text-lg font-medium text-white mb-2">Keine Rechnungen vorhanden</h3>
        <p class="text-neutral-500 max-w-md">
          Für das Jahr {{ activeYear }} wurden noch keine Rechnungen erfasst.
        </p>
      </div>

      <div v-else-if="filteredInvoices.length === 0" class="flex-1 flex items-center justify-center p-12 text-neutral-500">
        Keine Rechnungen für die aktuellen Filter.
      </div>

      <div v-else class="overflow-auto flex-1">
        <table class="w-full text-left border-collapse text-sm">
          <thead class="bg-neutral-950/50 sticky top-0 z-10">
            <tr>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Nummer</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Kunde</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Status</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Datum</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Fällig</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800 text-right">Total</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Aktionen</th>
            </tr>
          </thead>

          <tbody class="divide-y divide-neutral-800/50">
            <tr
              v-for="invoice in filteredInvoices"
              :key="invoice.id"
              class="hover:bg-neutral-800/30 transition-colors cursor-pointer"
              @click="openEditDialog(invoice)"
            >
              <td class="py-3 px-4 text-neutral-200 font-medium">{{ invoice.number }}</td>
              <td class="py-3 px-4">
                <div class="text-neutral-200">
                  {{ customerMap.get(invoice.customer_id)?.name || 'Unbekannter Kunde' }}
                </div>
                <div v-if="invoice.project_id" class="text-xs text-blue-400">
                  {{ projectMap.get(invoice.project_id)?.name || 'Projekt' }}
                </div>
              </td>
              <td class="py-3 px-4">
                <span
                  class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border"
                  :class="getStatusClass(invoice)"
                >
                  {{ getStatusLabel(invoice) }}
                </span>
              </td>
              <td class="py-3 px-4 text-neutral-300">{{ formatDate(invoice.date) }}</td>
              <td class="py-3 px-4 text-neutral-300">{{ formatDate(invoice.due_date) }}</td>
              <td class="py-3 px-4 text-right text-neutral-100 font-medium">{{ formatCurrency(invoice.total) }}</td>
              <td class="py-3 px-4" @click.stop>
                <div class="flex flex-wrap gap-2">
                  <button
                    class="text-xs px-2 py-1 rounded border border-neutral-700 hover:border-neutral-500 text-neutral-300"
                    @click="openEditDialog(invoice)"
                  >
                    Öffnen
                  </button>

                  <button
                    v-if="invoice.status !== 'draft'"
                    class="text-xs px-2 py-1 rounded border border-violet-700/60 hover:border-violet-500 text-violet-300"
                    @click="regeneratePdf(invoice)"
                  >
                    PDF erzeugen
                  </button>

                  <button
                    v-if="invoice.status !== 'draft'"
                    class="text-xs px-2 py-1 rounded border border-teal-700/60 hover:border-teal-500 text-teal-300"
                    @click="openPdf(invoice)"
                  >
                    PDF öffnen
                  </button>

                  <button
                    v-if="invoice.status !== 'draft'"
                    class="text-xs px-2 py-1 rounded border border-cyan-700/60 hover:border-cyan-500 text-cyan-300"
                    @click="previewPdf(invoice)"
                  >
                    Vorschau
                  </button>

                  <button
                    v-if="invoice.status === 'draft'"
                    class="text-xs px-2 py-1 rounded border border-blue-700/60 hover:border-blue-500 text-blue-300"
                    @click="markSent(invoice)"
                  >
                    Senden
                  </button>

                  <button
                    v-if="invoice.status === 'sent'"
                    class="text-xs px-2 py-1 rounded border border-green-700/60 hover:border-green-500 text-green-300"
                    @click="openPaymentDialog(invoice)"
                  >
                    Als bezahlt
                  </button>

                  <button
                    v-if="invoice.status === 'paid'"
                    class="text-xs px-2 py-1 rounded border border-amber-700/60 hover:border-amber-500 text-amber-300"
                    @click="undoPayment(invoice)"
                  >
                    Zahlung rückgängig
                  </button>

                  <button
                    v-if="invoice.status === 'draft' || invoice.status === 'sent'"
                    class="text-xs px-2 py-1 rounded border border-orange-700/60 hover:border-orange-500 text-orange-300"
                    @click="cancelInvoice(invoice)"
                  >
                    Stornieren
                  </button>

                  <button
                    v-if="invoice.status === 'draft' || invoice.status === 'cancelled'"
                    class="text-xs px-2 py-1 rounded border border-red-700/60 hover:border-red-500 text-red-300"
                    @click="handleDeleteInvoice(invoice.id)"
                  >
                    Löschen
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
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

    <div
      v-if="preview"
      class="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm p-4 flex items-center justify-center"
      @click.self="preview = null"
    >
      <div class="w-full max-w-6xl h-[88vh] bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden flex flex-col">
        <div class="px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
          <div class="text-sm text-neutral-300">PDF Vorschau: {{ preview.invoiceNumber }}</div>
          <button
            class="text-xs px-2 py-1 rounded border border-neutral-700 hover:border-neutral-500 text-neutral-300"
            @click="preview = null"
          >
            Schliessen
          </button>
        </div>
        <iframe :src="preview.dataUrl" class="w-full flex-1 bg-white" title="PDF Vorschau"></iframe>
      </div>
    </div>
  </div>
</template>

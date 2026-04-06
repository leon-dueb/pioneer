<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  PhTrash,
  PhPlus,
  PhFloppyDisk,
} from '@phosphor-icons/vue'
import { useRoute, useRouter } from 'vue-router'
import type { Customer, Invoice, InvoiceItem, InvoiceTemplateListItem, Project } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import InputField from '../../components/ui/InputField.vue'
import Input from '../../components/ui/input/Input.vue'
import Textarea from '../../components/ui/Textarea.vue'
import Button from '../../components/ui/button/Button.vue'
import PageHeader from '../../components/PageHeader.vue'
import CustomSelect from '../../components/ui/CustomSelect.vue'
import CustomDatePicker from '../../components/ui/CustomDatePicker.vue'
import IconButton from '../../components/ui/IconButton.vue'
import CustomerCreateModal from '../../components/invoices/CustomerCreateModal.vue'
import type { SelectOption } from '../../components/ui/CustomSelect.vue'

type InvoiceFormItem = {
  id?: number
  description: string
  quantity: number
  unit: string
  unit_price: number
}

const route = useRoute()
const router = useRouter()
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()

const customers = ref<Customer[]>([])
const projects = ref<Project[]>([])
const invoiceTemplates = ref<InvoiceTemplateListItem[]>([])
const currentInvoice = ref<Invoice | null>(null)
const itemRows = ref<InvoiceFormItem[]>([{ description: '', quantity: 1, unit: 'h', unit_price: 0 }])
const loading = ref(false)
const saving = ref(false)
const showCustomerModal = ref(false)
const selectedTemplateFile = ref<string>('')
const sourceTimeEntryIds = ref<number[]>([])

const paymentTermDays = ref<14 | 30 | 60>(30)

const form = ref({
  customer_id: null as number | null,
  date: new Date().toISOString().split('T')[0],
  description: '',
  notes: '',
  project_id: '' as string,
  currency: 'CHF',
})

const invoiceId = computed(() => {
  const raw = route.params.id
  if (!raw) return null
  const id = Number(raw)
  return Number.isFinite(id) ? id : null
})

const isEditMode = computed(() => invoiceId.value !== null)
const isReadOnly = computed(() => currentInvoice.value?.status === 'paid')

const customerOptions = computed<SelectOption[]>(() =>
  customers.value.map((c) => ({ value: c.id, label: c.name }))
)

const projectOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Kein Projekt' },
  ...projects.value
    .filter((p) => !p.is_archived || p.id === form.value.project_id)
    .map((p) => ({ value: p.id, label: p.name })),
])

const templateOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Keine Vorlage' },
  ...invoiceTemplates.value
    .filter((entry) => entry.valid && entry.template)
    .map((entry) => ({ value: entry.fileName, label: entry.template?.name || entry.fileName })),
])

const paymentTermOptions: SelectOption[] = [
  { value: 14, label: '14 Tage' },
  { value: 30, label: '30 Tage' },
  { value: 60, label: '60 Tage' },
]

const unitOptions: SelectOption[] = [
  { value: 'h', label: 'h' },
  { value: 'Stk', label: 'Stk' },
  { value: 'Pausch.', label: 'Pausch.' },
  { value: 'Tag', label: 'Tag' },
  { value: 'km', label: 'km' },
]

const addDaysToIso = (isoDate: string, days: number): string => {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + days)
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

const formatDateDisplay = (iso: string) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

const calculatedDueDate = computed(() => {
  if (!form.value.date) return ''
  return addDaysToIso(form.value.date, paymentTermDays.value)
})

const liveTotal = computed(() =>
  itemRows.value.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0),
    0
  )
)

const canSave = computed(
  () =>
    !!form.value.customer_id &&
    !!form.value.date &&
    itemRows.value.length > 0 &&
    itemRows.value.every(
      (item) =>
        item.description.trim().length > 0 &&
        Number(item.quantity) > 0 &&
        Number(item.unit_price) >= 0
    ) &&
    !isReadOnly.value
)

const addItem = () => {
  itemRows.value.push({ description: '', quantity: 1, unit: 'h', unit_price: 0 })
}

const removeItem = (index: number) => {
  if (itemRows.value.length === 1) {
    itemRows.value[0] = { description: '', quantity: 1, unit: 'h', unit_price: 0 }
    return
  }
  itemRows.value.splice(index, 1)
}

const loadDependencies = async () => {
  customers.value = await window.api.customers.list()
  projects.value = await window.api.settings.getActiveProjects()
  invoiceTemplates.value = await window.api.invoiceTemplates.list()
}

const applyTemplate = async () => {
  if (!selectedTemplateFile.value) return

  const template = await window.api.invoiceTemplates.apply(selectedTemplateFile.value)

  if (template.defaults.title) form.value.description = template.defaults.title
  if (template.defaults.notes) form.value.notes = template.defaults.notes
  if (template.defaults.project_id) form.value.project_id = template.defaults.project_id
  if (template.defaults.customer_id) form.value.customer_id = template.defaults.customer_id
  if (template.defaults.currency) form.value.currency = template.defaults.currency
  if (template.defaults.paymentTermDays) {
    const days = Number(template.defaults.paymentTermDays)
    if (days === 14 || days === 30 || days === 60) {
      paymentTermDays.value = days
    }
  }

  itemRows.value =
    template.lineItems.length > 0
      ? template.lineItems.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unit: item.unit || 'h',
          unit_price: item.unit_price,
        }))
      : [{ description: '', quantity: 1, unit: 'h', unit_price: 0 }]
}

const applyTimeDraftFromRoute = async () => {
  if (isEditMode.value) return

  const draftKey = typeof route.query.timeDraft === 'string' ? route.query.timeDraft : ''
  if (!draftKey) return

  const raw = sessionStorage.getItem(draftKey)
  if (!raw) return

  try {
    const parsed = JSON.parse(raw) as {
      sourceEntryIds?: number[]
      project_id?: string
      items?: Array<{ description: string; quantity: number; unit: string | null; unit_price: number }>
    }

    sourceTimeEntryIds.value = Array.isArray(parsed.sourceEntryIds)
      ? parsed.sourceEntryIds.filter((id) => Number.isInteger(id) && id > 0)
      : []

    if (parsed.project_id) {
      form.value.project_id = parsed.project_id
    }

    if (Array.isArray(parsed.items) && parsed.items.length > 0) {
      itemRows.value = parsed.items.map((item) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unit: item.unit || 'h',
        unit_price: Number(item.unit_price),
      }))
    }

    sessionStorage.removeItem(draftKey)
    const nextQuery = { ...route.query }
    delete nextQuery.timeDraft
    await router.replace({ path: route.path, query: nextQuery })
  } catch {
    sessionStorage.removeItem(draftKey)
  }
}

const inferPaymentTermDays = (invoiceDate: string, dueDate: string | null): 14 | 30 | 60 => {
  if (!dueDate) return 30
  const plus14 = addDaysToIso(invoiceDate, 14)
  const plus60 = addDaysToIso(invoiceDate, 60)
  if (plus14 === dueDate) return 14
  if (plus60 === dueDate) return 60
  return 30
}

const loadInvoice = async () => {
  if (!invoiceId.value) return
  const invoice = await window.api.invoices.get(invoiceId.value)
  if (!invoice) {
    showError('Rechnung wurde nicht gefunden.')
    await router.push('/invoices')
    return
  }

  currentInvoice.value = invoice
  paymentTermDays.value = inferPaymentTermDays(invoice.date, invoice.due_date)
  form.value = {
    customer_id: invoice.customer_id,
    date: invoice.date,
    description: invoice.description || '',
    notes: invoice.notes || '',
    project_id: invoice.project_id || '',
    currency: invoice.currency || 'CHF',
  }

  const items = await window.api.invoiceItems.list(invoice.id)
  itemRows.value =
    items.length > 0
      ? items.map((item: InvoiceItem) => ({
          id: item.id,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit || 'h',
          unit_price: item.unit_price,
        }))
      : [{ description: '', quantity: 1, unit: 'h', unit_price: 0 }]
}

const syncInvoiceItems = async (invoiceIdValue: number, nextItems: InvoiceFormItem[]) => {
  const existing = await window.api.invoiceItems.list(invoiceIdValue)
  const nextById = new Map<number, InvoiceFormItem>()

  for (const item of nextItems) {
    if (item.id) nextById.set(item.id, item)
  }

  for (const current of existing) {
    if (!nextById.has(current.id)) await window.api.invoiceItems.softDelete(current.id)
  }

  for (const item of nextItems) {
    const payload = {
      invoice_id: invoiceIdValue,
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

const saveInvoice = async () => {
  if (!canSave.value) return

  const cleanItems = itemRows.value.filter((item) => item.description.trim().length > 0)
  const isNewInvoice = !currentInvoice.value?.id

  saving.value = true
  try {
    let savedId: number

    if (currentInvoice.value?.id) {
      const updated = await window.api.invoices.update(currentInvoice.value.id, {
        customer_id: form.value.customer_id!,
        date: form.value.date,
        due_date: calculatedDueDate.value || null,
        description: form.value.description || null,
        notes: form.value.notes || null,
        project_id: form.value.project_id || null,
        currency: form.value.currency,
      })
      savedId = updated.id
    } else {
      const created = await window.api.invoices.create({
        number: '',
        customer_id: form.value.customer_id!,
        date: form.value.date,
        due_date: calculatedDueDate.value || null,
        status: 'draft',
        total: 0,
        currency: form.value.currency,
        description: form.value.description || null,
        notes: form.value.notes || null,
        pdf_path: null,
        project_id: form.value.project_id || null,
      })
      savedId = created.id
      currentInvoice.value = created
    }

    await syncInvoiceItems(savedId, cleanItems)

    if (isNewInvoice && sourceTimeEntryIds.value.length > 0) {
      await window.api.timeTracking.markBilled(sourceTimeEntryIds.value, savedId)
    }

    showSuccess('Rechnung gespeichert.')
    await router.push('/invoices')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Rechnung konnte nicht gespeichert werden: ${message}`)
  } finally {
    saving.value = false
  }
}

const deleteInvoice = async () => {
  if (!currentInvoice.value?.id) return
  const invoice = currentInvoice.value

  if (invoice.status !== 'draft' && invoice.status !== 'cancelled') {
    showInfo('Nur Entwurf- oder stornierte Rechnungen können gelöscht werden.')
    return
  }

  const shouldDelete = await dialog.confirm({
    title: 'Rechnung löschen',
    message: `Rechnung ${invoice.number} wirklich löschen?`,
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!shouldDelete) return

  await window.api.invoices.softDelete(invoice.id)
  showSuccess('Rechnung gelöscht.')
  await router.push('/invoices')
}

const onCustomerCreated = (newCustomer: Customer) => {
  customers.value = [...customers.value, newCustomer]
  form.value.customer_id = newCustomer.id
  showCustomerModal.value = false
}

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (isEditMode.value) {
      await loadInvoice()
    } else {
      if (customers.value.length > 0) {
        form.value.customer_id = customers.value[0].id
      }
      await applyTimeDraftFromRoute()
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Daten konnten nicht geladen werden: ${message}`)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="h-full flex flex-col overflow-y-auto">
    <div class="p-6 max-w-6xl mx-auto w-full space-y-6 pb-20">
      <!-- Header -->
      <PageHeader
        :title="isEditMode ? 'Rechnung bearbeiten' : 'Neue Rechnung'"
        :show-back="true"
        back-label="Rechnungen"
        @back="router.push('/invoices')"
      >
        <template #actions>
          <Button
            v-if="isEditMode && currentInvoice?.id && !isReadOnly"
            variant="ghost"
            size="sm"
            @click="deleteInvoice"
            class="text-danger hover:bg-danger-bg"
          >
            <PhTrash :size="15" class="mr-1" />
            Löschen
          </Button>
          <Button variant="primary" :loading="saving" :disabled="!canSave" @click="saveInvoice">
            <PhFloppyDisk :size="15" class="mr-1" />
            {{ isEditMode ? 'Speichern' : 'Entwurf erstellen' }}
          </Button>
        </template>
      </PageHeader>

      <!-- Read-only banner -->
      <div
        v-if="isReadOnly"
        class="rounded-lg border border-warning bg-warning-bg px-4 py-3 text-sm text-warning"
      >
        Diese Rechnung ist bereits bezahlt und kann nicht mehr bearbeitet werden.
      </div>

      <!-- Loading skeleton -->
      <div v-if="loading" class="space-y-4">
        <div class="h-48 rounded-lg bg-bg-hover animate-pulse" />
        <div class="h-64 rounded-lg bg-bg-hover animate-pulse" />
      </div>

      <template v-else>
        <!-- Two-column layout -->
        <div class="grid grid-cols-1 xl:grid-cols-[1fr_1.3fr] gap-6">

          <!-- Left: General info -->
          <section class="bg-bg-surface border border-border-subtle rounded-lg p-5 space-y-4">
            <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wide">Allgemein</h2>

            <!-- Customer -->
            <InputField v-if="!isEditMode" label="Vorlage">
              <div class="flex gap-2 items-center">
                <div class="flex-1">
                  <CustomSelect
                    v-model="selectedTemplateFile"
                    :options="templateOptions"
                    placeholder="Vorlage auswählen…"
                    :disabled="isReadOnly"
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  :disabled="!selectedTemplateFile || isReadOnly"
                  @click="applyTemplate"
                >
                  Anwenden
                </Button>
              </div>
            </InputField>

            <!-- Customer -->
            <InputField label="Kunde *">
              <div class="space-y-1.5">
                <CustomSelect
                  v-model="form.customer_id"
                  :options="customerOptions"
                  placeholder="Kunde auswählen…"
                  :searchable="customerOptions.length > 5"
                  :disabled="isReadOnly"
                  add-label="Neuer Kunde erstellen"
                  @add="showCustomerModal = true"
                />
                <p v-if="customerOptions.length === 0" class="text-xs text-text-muted">
                  Noch keine Kunden angelegt.
                  <button
                    type="button"
                    class="text-accent hover:underline"
                    @click="showCustomerModal = true"
                  >
                    Ersten Kunden erstellen
                  </button>
                </p>
              </div>
            </InputField>

            <!-- Description / Title -->
            <InputField label="Titel / Beschreibung">
              <Input
                v-model="form.description"
                :disabled="isReadOnly"
                placeholder="z.B. Webentwicklung März 2025"
              />
            </InputField>

            <!-- Date + Payment terms -->
            <div class="grid grid-cols-2 gap-3">
              <InputField label="Datum *">
                <CustomDatePicker v-model="form.date" :disabled="isReadOnly" />
              </InputField>

              <InputField label="Zahlungsziel">
                <CustomSelect
                  v-model="paymentTermDays"
                  :options="paymentTermOptions"
                  :disabled="isReadOnly"
                />
              </InputField>
            </div>

            <!-- Due date display -->
            <div
              v-if="calculatedDueDate"
              class="flex items-center justify-between rounded-md bg-bg px-3 py-2 border border-border-subtle"
            >
              <span class="text-xs text-text-muted">Fällig am</span>
              <span class="text-sm font-medium text-text-primary tabular-nums">
                {{ formatDateDisplay(calculatedDueDate) }}
              </span>
            </div>

            <!-- Project -->
            <InputField label="Projekt">
              <CustomSelect
                v-model="form.project_id"
                :options="projectOptions"
                :disabled="isReadOnly"
              />
            </InputField>

            <!-- Notes -->
            <InputField label="Notizen">
              <Textarea
                v-model="form.notes"
                :disabled="isReadOnly"
                rows="3"
                placeholder="Zusatzinformationen zur Rechnung…"
              />
            </InputField>
          </section>

          <!-- Right: Items + Summary -->
          <div class="space-y-4">
            <!-- Items section -->
            <section class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden">
              <div class="px-5 py-3 border-b border-border-subtle flex items-center justify-between">
                <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wide">Positionen</h2>
                <Button v-if="!isReadOnly" variant="ghost" size="sm" @click="addItem">
                  <PhPlus :size="14" class="mr-1" />
                  Position
                </Button>
              </div>

              <!-- Items table -->
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead class="bg-bg-hover">
                    <tr>
                      <th class="py-2.5 px-3 text-left text-xs font-medium text-text-secondary">
                        Beschreibung
                      </th>
                      <th class="py-2.5 px-3 text-right text-xs font-medium text-text-secondary w-20">
                        Menge
                      </th>
                      <th class="py-2.5 px-3 text-left text-xs font-medium text-text-secondary w-24">
                        Einheit
                      </th>
                      <th class="py-2.5 px-3 text-right text-xs font-medium text-text-secondary w-28">
                        Preis
                      </th>
                      <th class="py-2.5 px-3 text-right text-xs font-medium text-text-secondary w-28">
                        Total
                      </th>
                      <th class="py-2.5 px-3 w-8" />
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border-subtle">
                    <tr v-for="(item, index) in itemRows" :key="item.id || `row-${index}`">
                      <td class="py-2 px-3">
                        <Input
                          v-model="item.description"
                          :disabled="isReadOnly"
                          placeholder="Leistungsbeschreibung"
                          class="w-full"
                        />
                      </td>
                      <td class="py-2 px-3">
                        <Input
                          v-model="item.quantity"
                          :disabled="isReadOnly"
                          type="number"
                          min="0.01"
                          step="0.01"
                          class="w-full text-right"
                        />
                      </td>
                      <td class="py-2 px-3">
                        <CustomSelect
                          v-model="item.unit"
                          :options="unitOptions"
                          :disabled="isReadOnly"
                          placeholder="h"
                        />
                      </td>
                      <td class="py-2 px-3">
                        <Input
                          v-model="item.unit_price"
                          :disabled="isReadOnly"
                          type="number"
                          min="0"
                          step="0.05"
                          class="w-full text-right"
                        />
                      </td>
                      <td class="py-2 px-3 text-right text-text-secondary tabular-nums whitespace-nowrap">
                        {{ (Number(item.quantity || 0) * Number(item.unit_price || 0)).toFixed(2) }}
                      </td>
                      <td class="py-2 px-3">
                        <IconButton
                          v-if="!isReadOnly"
                          :icon="PhTrash"
                          label="Position entfernen"
                          variant="danger"
                          @click="removeItem(index)"
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- Add row -->
              <div v-if="!isReadOnly" class="px-3 py-2 border-t border-border-subtle">
                <button
                  type="button"
                  @click="addItem"
                  class="flex items-center gap-1.5 text-sm text-accent hover:text-accent-hover transition-colors"
                >
                  <PhPlus :size="14" />
                  Position hinzufügen
                </button>
              </div>
            </section>

            <!-- Summary -->
            <section class="bg-bg-surface border border-border-subtle rounded-lg p-5">
              <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wide mb-4">
                Zusammenfassung
              </h2>
              <div class="space-y-2">
                <div class="flex items-center justify-between text-sm">
                  <span class="text-text-secondary">Positionen</span>
                  <span class="text-text-primary tabular-nums">{{ itemRows.length }}</span>
                </div>
                <div class="flex items-center justify-between border-t border-border-subtle pt-2">
                  <span class="text-base font-semibold text-text-primary">Total {{ form.currency }}</span>
                  <span class="text-xl font-bold text-text-primary tabular-nums">
                    {{ liveTotal.toFixed(2) }}
                  </span>
                </div>
                <div
                  v-if="calculatedDueDate"
                  class="flex items-center justify-between text-sm text-text-secondary pt-1"
                >
                  <span>Fällig am</span>
                  <span class="tabular-nums">{{ formatDateDisplay(calculatedDueDate) }}</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </template>
    </div>

    <!-- Customer create modal -->
    <CustomerCreateModal
      :open="showCustomerModal"
      @close="showCustomerModal = false"
      @created="onCustomerCreated"
    />
  </div>
</template>

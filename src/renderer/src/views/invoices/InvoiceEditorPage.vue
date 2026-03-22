<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ChevronLeft, ChevronRight, List, Plus, Save, Trash2 } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import type { Customer, Invoice, InvoiceItem, Project } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import InputField from '../../components/ui/InputField.vue'
import Select from '../../components/ui/Select.vue'
import Input from '../../components/ui/input/Input.vue'
import Textarea from '../../components/ui/Textarea.vue'
import Button from '../../components/ui/button/Button.vue'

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
const currentInvoice = ref<Invoice | null>(null)
const itemRows = ref<InvoiceFormItem[]>([{ description: '', quantity: 1, unit: '', unit_price: 0 }])
const loading = ref(false)
const saving = ref(false)
const step = ref(1)
const paymentTermDays = ref<14 | 30>(30)

const form = ref({
  customer_id: 0,
  date: new Date().toISOString().split('T')[0],
  notes: '',
  project_id: '',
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

const stepLabels = ['Basisdaten', 'Positionen', 'Prüfung']

const stepOneValid = computed(() => !!form.value.customer_id && !!form.value.date)
const stepTwoValid = computed(
  () =>
    itemRows.value.length > 0 &&
    itemRows.value.every(
      (item) =>
        item.description.trim().length > 0 && Number(item.quantity) > 0 && Number(item.unit_price) >= 0
    )
)
const canSave = computed(() => stepOneValid.value && stepTwoValid.value && !isReadOnly.value)

const addDaysToIso = (isoDate: string, days: number): string => {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + days)
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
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

const addItem = () => {
  itemRows.value.push({ description: '', quantity: 1, unit: '', unit_price: 0 })
}

const removeItem = (index: number) => {
  if (itemRows.value.length === 1) {
    itemRows.value[0] = { description: '', quantity: 1, unit: '', unit_price: 0 }
    return
  }
  itemRows.value.splice(index, 1)
}

const goBackToList = async () => {
  await router.push('/invoices')
}

const goToStep = (target: number) => {
  if (target <= 1) {
    step.value = 1
    return
  }
  if (target === 2 && stepOneValid.value) {
    step.value = 2
    return
  }
  if (target === 3 && stepOneValid.value && stepTwoValid.value) {
    step.value = 3
  }
}

const nextStep = () => goToStep(step.value + 1)
const prevStep = () => goToStep(step.value - 1)

const loadDependencies = async () => {
  customers.value = await window.api.customers.list()
  projects.value = await window.api.settings.getActiveProjects()
}

const inferPaymentTermDays = (invoiceDate: string, dueDate: string | null): 14 | 30 => {
  if (!dueDate) return 30
  const plus14 = addDaysToIso(invoiceDate, 14)
  return plus14 === dueDate ? 14 : 30
}

const loadInvoice = async () => {
  if (!invoiceId.value) return
  const invoice = await window.api.invoices.get(invoiceId.value)
  if (!invoice) {
    showError('Rechnung wurde nicht gefunden.')
    await goBackToList()
    return
  }

  currentInvoice.value = invoice
  paymentTermDays.value = inferPaymentTermDays(invoice.date, invoice.due_date)
  form.value = {
    customer_id: invoice.customer_id,
    date: invoice.date,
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
          unit: item.unit || '',
          unit_price: item.unit_price,
        }))
      : [{ description: '', quantity: 1, unit: '', unit_price: 0 }]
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

  saving.value = true
  try {
    let savedId: number

    if (currentInvoice.value?.id) {
      const updated = await window.api.invoices.update(currentInvoice.value.id, {
        customer_id: form.value.customer_id,
        date: form.value.date,
        due_date: calculatedDueDate.value || null,
        notes: form.value.notes || null,
        project_id: form.value.project_id || null,
        currency: form.value.currency,
      })
      savedId = updated.id
    } else {
      const created = await window.api.invoices.create({
        number: '',
        customer_id: form.value.customer_id,
        date: form.value.date,
        due_date: calculatedDueDate.value || null,
        status: 'draft',
        total: 0,
        currency: form.value.currency,
        notes: form.value.notes || null,
        pdf_path: null,
        project_id: form.value.project_id || null,
      })
      savedId = created.id
      currentInvoice.value = created
    }

    await syncInvoiceItems(savedId, cleanItems)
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
  await goBackToList()
}

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (customers.value.length > 0 && !isEditMode.value) {
      form.value.customer_id = customers.value[0].id
    }
    if (isEditMode.value) {
      await loadInvoice()
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Rechnungsdaten konnten nicht geladen werden: ${message}`)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-6xl mx-auto space-y-6">
    <div class="flex items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-text-primary">
          {{ isEditMode ? 'Rechnung bearbeiten' : 'Neue Rechnung' }}
        </h1>
        <p class="text-sm text-text-secondary mt-1">
          {{ isEditMode ? 'Schrittweise bearbeiten und speichern.' : 'Rechnung in 3 Schritten erstellen.' }}
        </p>
      </div>
      <Button variant="secondary" @click="goBackToList">
        <List class="w-4 h-4" aria-hidden="true" />
        Zur Liste
      </Button>
    </div>

    <div class="bg-bg-surface border border-border-subtle rounded-lg p-4 flex flex-wrap gap-2">
      <button
        v-for="(label, index) in stepLabels"
        :key="label"
        type="button"
        class="px-3 py-2 text-sm rounded-md border transition-colors"
        :class="[
          step === index + 1
            ? 'bg-accent text-white border-accent'
            : 'bg-bg text-text-secondary border-border hover:bg-bg-hover hover:text-text-primary',
        ]"
        @click="goToStep(index + 1)"
      >
        {{ index + 1 }}. {{ label }}
      </button>
    </div>

    <div v-if="loading" class="h-64 rounded-lg bg-bg-hover animate-pulse" />

    <template v-else>
      <div v-show="step === 1" class="bg-bg-surface border border-border-subtle rounded-lg p-6 space-y-5">
        <h2 class="text-base font-semibold text-text-primary">Basisdaten</h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Kunde">
            <Select v-model="form.customer_id" :disabled="isReadOnly">
              <option v-for="customer in customers" :key="customer.id" :value="customer.id">
                {{ customer.name }}
              </option>
            </Select>
          </InputField>

          <InputField label="Projekt (optional)">
            <Select v-model="form.project_id" :disabled="isReadOnly">
              <option value="">Kein Projekt</option>
              <option
                v-for="project in projects.filter((p) => !p.is_archived || p.id === form.project_id)"
                :key="project.id"
                :value="project.id"
              >
                {{ project.name }}
              </option>
            </Select>
          </InputField>

          <InputField label="Rechnungsdatum">
            <Input v-model="form.date" type="date" class="w-full" :disabled="isReadOnly" />
          </InputField>

          <InputField label="Fälligkeit">
            <Select v-model="paymentTermDays" :disabled="isReadOnly">
              <option :value="14">14 Tage</option>
              <option :value="30">30 Tage</option>
            </Select>
          </InputField>
        </div>

        <div class="rounded-md border border-border-subtle bg-bg px-4 py-3">
          <p class="text-xs uppercase tracking-wide text-text-muted">Automatisch berechnet</p>
          <p class="text-sm font-medium text-text-primary mt-1">Fällig am {{ calculatedDueDate || '—' }}</p>
        </div>

        <InputField label="Notizen">
          <Textarea v-model="form.notes" :disabled="isReadOnly" rows="4" placeholder="Zusatzinformationen" />
        </InputField>
      </div>

      <div v-show="step === 2" class="bg-bg-surface border border-border-subtle rounded-lg p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-semibold text-text-primary">Positionen</h2>
          <Button v-if="!isReadOnly" variant="secondary" size="sm" @click="addItem">
            <Plus class="w-4 h-4" aria-hidden="true" />
            Position hinzufügen
          </Button>
        </div>

        <div class="rounded-md border border-border overflow-hidden">
          <table class="w-full text-sm">
            <thead class="bg-bg-hover">
              <tr>
                <th class="py-2 px-3 text-left font-medium text-text-secondary">Beschreibung</th>
                <th class="py-2 px-3 text-right font-medium text-text-secondary w-24">Menge</th>
                <th class="py-2 px-3 text-left font-medium text-text-secondary w-24">Einheit</th>
                <th class="py-2 px-3 text-right font-medium text-text-secondary w-32">Einzelpreis</th>
                <th class="py-2 px-3 text-right font-medium text-text-secondary w-32">Total</th>
                <th class="py-2 px-3 w-10" />
              </tr>
            </thead>
            <tbody class="divide-y divide-border-subtle">
              <tr v-for="(item, index) in itemRows" :key="item.id || `row-${index}`">
                <td class="py-2 px-3">
                  <Input v-model="item.description" :disabled="isReadOnly" placeholder="Leistung" class="w-full" />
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
                  <Input v-model="item.unit" :disabled="isReadOnly" placeholder="h" class="w-full" />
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
                <td class="py-2 px-3 text-right text-text-secondary tabular-nums">
                  {{ (Number(item.quantity || 0) * Number(item.unit_price || 0)).toFixed(2) }} CHF
                </td>
                <td class="py-2 px-3">
                  <button
                    v-if="!isReadOnly"
                    class="p-1 rounded text-text-muted hover:text-danger hover:bg-danger-bg transition-colors duration-100"
                    @click="removeItem(index)"
                    :aria-label="`Position ${index + 1} entfernen`"
                  >
                    <Trash2 class="w-4 h-4" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-show="step === 3" class="bg-bg-surface border border-border-subtle rounded-lg p-6 space-y-5">
        <h2 class="text-base font-semibold text-text-primary">Prüfung</h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div class="rounded-md border border-border-subtle p-4 bg-bg">
            <p class="text-text-muted">Kunde</p>
            <p class="text-text-primary font-medium">
              {{ customers.find((c) => c.id === Number(form.customer_id))?.name || '—' }}
            </p>
          </div>
          <div class="rounded-md border border-border-subtle p-4 bg-bg">
            <p class="text-text-muted">Rechnungsdatum</p>
            <p class="text-text-primary font-medium">{{ form.date || '—' }}</p>
          </div>
          <div class="rounded-md border border-border-subtle p-4 bg-bg">
            <p class="text-text-muted">Fälligkeit</p>
            <p class="text-text-primary font-medium">{{ calculatedDueDate || '—' }}</p>
          </div>
          <div class="rounded-md border border-border-subtle p-4 bg-bg">
            <p class="text-text-muted">Positionen</p>
            <p class="text-text-primary font-medium">{{ itemRows.length }}</p>
          </div>
        </div>

        <div class="rounded-md border border-border-subtle p-4 bg-bg flex items-center justify-between">
          <span class="text-sm text-text-secondary">Gesamttotal</span>
          <span class="text-xl font-semibold text-text-primary tabular-nums">{{ liveTotal.toFixed(2) }} CHF</span>
        </div>

        <p v-if="isReadOnly" class="text-sm text-warning">
          Diese Rechnung ist bereits bezahlt und kann nicht mehr bearbeitet werden.
        </p>
      </div>

      <div class="flex items-center justify-between gap-3 pt-2">
        <div>
          <Button
            v-if="isEditMode && currentInvoice?.id"
            variant="danger"
            :disabled="isReadOnly"
            @click="deleteInvoice"
          >
            <Trash2 class="w-4 h-4" aria-hidden="true" />
            Rechnung löschen
          </Button>
        </div>

        <div class="flex items-center gap-2">
          <Button variant="ghost" :disabled="step === 1" @click="prevStep">
            <ChevronLeft class="w-4 h-4" aria-hidden="true" />
            Zurück
          </Button>

          <Button
            v-if="step < 3"
            variant="secondary"
            :disabled="(step === 1 && !stepOneValid) || (step === 2 && !stepTwoValid)"
            @click="nextStep"
          >
            Weiter
            <ChevronRight class="w-4 h-4" aria-hidden="true" />
          </Button>

          <Button
            v-else
            variant="primary"
            :loading="saving"
            :disabled="!canSave"
            @click="saveInvoice"
          >
            <Save class="w-4 h-4" aria-hidden="true" />
            Rechnung speichern
          </Button>
        </div>
      </div>
    </template>
  </div>
</template>

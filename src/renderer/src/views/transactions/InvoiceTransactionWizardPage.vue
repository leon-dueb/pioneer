<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { Customer, Invoice, InvoiceItem, InvoiceTemplateListItem, Project } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { formatCurrency, formatDate } from '../../lib/formatters'
import PageHeader from '../../components/PageHeader.vue'
import Button from '../../components/ui/button/Button.vue'
import WizardProgressStepper from '../../components/ui/WizardProgressStepper.vue'
import InputField from '../../components/ui/InputField.vue'
import Input from '../../components/ui/input/Input.vue'
import Textarea from '../../components/ui/Textarea.vue'
import CustomSelect from '../../components/ui/CustomSelect.vue'
import CustomDatePicker from '../../components/ui/CustomDatePicker.vue'
import type { SelectOption } from '../../components/ui/CustomSelect.vue'

type SourceType = 'transactions' | 'invoices' | 'expenses' | 'dashboard'

type InvoiceFormItem = {
  id?: number
  description: string
  quantity: number
  unit: string
  unit_price: number
}

const route = useRoute()
const router = useRouter()
const { showError, showSuccess, showWarning } = useFeedback()
const dialog = useDialog()

const loading = ref(false)
const saving = ref(false)
const stepIndex = ref(0)
const maxReachable = ref(0)

const customers = ref<Customer[]>([])
const projects = ref<Project[]>([])
const templates = ref<InvoiceTemplateListItem[]>([])
const selectedTemplateFile = ref('')
const paymentTermDays = ref<14 | 30 | 60>(30)
const currentInvoice = ref<Invoice | null>(null)
const sourceTimeEntryIds = ref<number[]>([])

const form = ref({
  customer_id: null as number | null,
  date: new Date().toISOString().split('T')[0],
  description: '',
  notes: '',
  project_id: '',
  currency: 'CHF',
})

const itemRows = ref<InvoiceFormItem[]>([{ description: '', quantity: 1, unit: 'h', unit_price: 0 }])

const invoiceId = computed(() => {
  const raw = route.params.id
  if (!raw) return null
  const id = Number(raw)
  return Number.isFinite(id) ? id : null
})

const isEditMode = computed(() => invoiceId.value !== null)
const isReadOnly = computed(() => currentInvoice.value?.status === 'paid')

const steps = [
  { id: 'template', label: 'Vorlage' },
  { id: 'basics', label: 'Kunde & Daten' },
  { id: 'items', label: 'Positionen' },
  { id: 'review', label: 'Überprüfung' },
]

const source = computed<SourceType>(() => {
  const querySource = route.query.source
  if (querySource === 'invoices') return 'invoices'
  if (querySource === 'expenses') return 'expenses'
  if (querySource === 'dashboard') return 'dashboard'
  if (isEditMode.value) return 'invoices'
  if (route.path.startsWith('/invoices')) return 'invoices'
  return 'transactions'
})

const backTarget = computed(() => {
  if (source.value === 'expenses') return '/expenses'
  if (source.value === 'transactions') return '/transactions'
  if (source.value === 'dashboard') return '/dashboard'
  return '/invoices'
})

const customerOptions = computed<SelectOption[]>(() =>
  customers.value.map((customer) => ({ value: customer.id, label: customer.name }))
)

const projectOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Kein Projekt' },
  ...projects.value.map((project) => ({ value: project.id, label: project.name })),
])

const templateOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Keine Vorlage' },
  ...templates.value
    .filter((entry) => entry.valid && entry.template)
    .map((entry) => ({ value: entry.fileName, label: entry.template?.name || entry.fileName })),
])

const liveTotal = computed(() =>
  itemRows.value.reduce((sum, row) => sum + Number(row.quantity || 0) * Number(row.unit_price || 0), 0)
)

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

const inferPaymentTermDays = (invoiceDate: string, dueDate: string | null): 14 | 30 | 60 => {
  if (!dueDate) return 30
  const plus14 = addDaysToIso(invoiceDate, 14)
  const plus60 = addDaysToIso(invoiceDate, 60)
  if (plus14 === dueDate) return 14
  if (plus60 === dueDate) return 60
  return 30
}

const canContinue = computed(() => {
  if (stepIndex.value === 0) return true
  if (stepIndex.value === 1) return !!form.value.customer_id && !!form.value.date
  if (stepIndex.value === 2) {
    return itemRows.value.length > 0 && itemRows.value.every((row) => row.description.trim() && Number(row.quantity) > 0 && Number(row.unit_price) >= 0)
  }
  return true
})

let initialSnapshot = ''
const captureSnapshot = () =>
  JSON.stringify({ form: form.value, items: itemRows.value, paymentTermDays: paymentTermDays.value })

const hasUnsavedChanges = computed(() => {
  if (isEditMode.value) {
    return captureSnapshot() !== initialSnapshot
  }
  const hasItems = itemRows.value.some((row) => row.description.trim().length > 0 || Number(row.quantity) !== 1 || Number(row.unit_price) > 0)
  return stepIndex.value > 0 || hasItems || form.value.description.trim().length > 0 || form.value.notes.trim().length > 0
})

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
    if (days === 14 || days === 30 || days === 60) paymentTermDays.value = days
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

const goNext = async () => {
  if (!canContinue.value) {
    showError('Bitte vervollständige die Pflichtfelder für diesen Schritt.')
    return
  }

  if (stepIndex.value === 0 && selectedTemplateFile.value) {
    try {
      await applyTemplate()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      showError(`Vorlage konnte nicht übernommen werden: ${message}`)
      return
    }
  }

  if (stepIndex.value < steps.length - 1) {
    stepIndex.value += 1
    maxReachable.value = Math.max(maxReachable.value, stepIndex.value)
  }
}

const goBack = () => {
  if (stepIndex.value > 0) {
    stepIndex.value -= 1
    return
  }
  router.push(backTarget.value)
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

const save = async () => {
  if (!canContinue.value || saving.value || isReadOnly.value) return

  const cleanItems = itemRows.value.filter((item) => item.description.trim().length > 0)
  if (cleanItems.length === 0) {
    showError('Bitte mindestens eine Position erfassen.')
    return
  }

  try {
    saving.value = true

    if (isEditMode.value && invoiceId.value) {
      await window.api.invoices.update(invoiceId.value, {
        customer_id: form.value.customer_id!,
        date: form.value.date,
        due_date: calculatedDueDate.value || null,
        description: form.value.description || null,
        notes: form.value.notes || null,
        project_id: form.value.project_id || null,
        currency: form.value.currency,
      })

      await syncInvoiceItems(invoiceId.value, cleanItems)

      // A sent invoice already has a PDF; refresh it so date/amount/item edits
      // aren't left stale on disk. No-op for drafts. The edit itself is already
      // saved, so a PDF failure is a warning, not a save failure.
      try {
        await window.api.invoices.regenerateIfSent(invoiceId.value)
      } catch (pdfError) {
        const message = pdfError instanceof Error ? pdfError.message : String(pdfError)
        showWarning(`Rechnung gespeichert, aber die PDF konnte nicht neu erzeugt werden: ${message}`)
      }

      showSuccess('Rechnung gespeichert.')
      await router.push('/invoices')
    } else {
      const invoice = await window.api.invoices.create({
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

      await syncInvoiceItems(invoice.id, cleanItems)

      if (sourceTimeEntryIds.value.length > 0) {
        await window.api.timeTracking.markBilled(sourceTimeEntryIds.value, invoice.id)
      }

      showSuccess('Rechnungsbuchung gespeichert.')
      await router.push(backTarget.value)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Rechnungsbuchung konnte nicht gespeichert werden: ${message}`)
  } finally {
    saving.value = false
  }
}

const loadDependencies = async () => {
  customers.value = await window.api.customers.list()
  projects.value = await window.api.settings.getActiveProjects()
  templates.value = await window.api.invoiceTemplates.list()
}

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (isEditMode.value) {
      await loadInvoice()
      if (currentInvoice.value) {
        stepIndex.value = 1
        maxReachable.value = steps.length - 1
        initialSnapshot = captureSnapshot()
      }
    } else {
      if (customers.value.length > 0) form.value.customer_id = customers.value[0].id
      await applyTimeDraftFromRoute()
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Daten konnten nicht geladen werden: ${message}`)
  } finally {
    loading.value = false
  }
})

onBeforeRouteLeave(async () => {
  if (!hasUnsavedChanges.value || saving.value) return true
  return await dialog.confirm({
    title: 'Ungespeicherte Änderungen',
    message: 'Du hast ungespeicherte Änderungen. Möchtest du die Seite wirklich verlassen?',
    confirmText: 'Verlassen',
    cancelText: 'Bleiben',
    variant: 'danger',
  })
})
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-6xl mx-auto space-y-6 overflow-y-auto">
    <PageHeader
      :title="isEditMode ? 'Rechnung bearbeiten' : 'Rechnungsbuchung'"
      subtitle="Vorlage, Kundendaten, Positionen und finale Prüfung in einem geführten Ablauf."
    >
      <template #actions>
        <Button variant="secondary" @click="goBack">Zurück</Button>
      </template>
    </PageHeader>

    <div
      v-if="isReadOnly"
      class="rounded-lg border border-warning bg-warning-bg px-4 py-3 text-sm text-warning"
    >
      Bezahlte Rechnungen sind schreibgeschützt. Zahlung zuerst rückgängig machen, um sie zu bearbeiten.
    </div>

    <section v-if="loading" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
      <p class="text-sm text-text-muted">Daten werden geladen…</p>
    </section>

    <template v-else>
      <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
        <WizardProgressStepper
          :steps="steps"
          :current-index="stepIndex"
          :max-reachable-index="maxReachable"
          @go-to="(index) => { if (index <= maxReachable) stepIndex = index }"
        />
      </section>

      <section v-if="stepIndex === 0" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-semibold text-text-primary">Schritt 1: Vorlage (optional)</h2>
        <p v-if="isEditMode" class="text-sm text-warning">
          Achtung: Das Anwenden einer Vorlage überschreibt die bereits geladenen Rechnungsdaten und Positionen.
        </p>
        <InputField label="Vorlage">
          <div class="flex gap-2 items-center">
            <div class="flex-1">
              <CustomSelect
                v-model="selectedTemplateFile"
                :options="templateOptions"
                placeholder="Vorlage auswählen…"
                :disabled="isReadOnly"
              />
            </div>
            <Button variant="secondary" :disabled="!selectedTemplateFile || isReadOnly" @click="applyTemplate">Übernehmen</Button>
          </div>
        </InputField>
        <p class="text-sm text-text-secondary">Du kannst diesen Schritt überspringen. Alle Werte bleiben später editierbar.</p>
      </section>

      <section v-else-if="stepIndex === 1" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-semibold text-text-primary">Schritt 2: Kunde & Rechnungsdaten</h2>

        <InputField label="Kunde *">
          <CustomSelect
            v-model="form.customer_id"
            :options="customerOptions"
            placeholder="Kunde auswählen…"
            :searchable="customerOptions.length > 5"
            :disabled="isReadOnly"
          />
        </InputField>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Datum *">
            <CustomDatePicker v-model="form.date" :disabled="isReadOnly" />
          </InputField>

          <InputField label="Zahlungsziel">
            <select
              v-model.number="paymentTermDays"
              :disabled="isReadOnly"
              class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option :value="14">14 Tage</option>
              <option :value="30">30 Tage</option>
              <option :value="60">60 Tage</option>
            </select>
          </InputField>
        </div>

        <div class="rounded-lg border border-border-subtle bg-bg p-3 flex items-center justify-between">
          <span class="text-sm text-text-muted">Fällig am</span>
          <span class="text-sm font-medium text-text-primary">{{ formatDate(calculatedDueDate) }}</span>
        </div>

        <InputField label="Projekt">
          <CustomSelect v-model="form.project_id" :options="projectOptions" :disabled="isReadOnly" />
        </InputField>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Beschreibung">
            <Input v-model="form.description" placeholder="Titel der Rechnung" class="w-full" :disabled="isReadOnly" />
          </InputField>
          <InputField label="Währung">
            <Input v-model="form.currency" class="w-full" :disabled="isReadOnly" />
          </InputField>
        </div>

        <InputField label="Notizen">
          <Textarea v-model="form.notes" rows="3" :disabled="isReadOnly" />
        </InputField>
      </section>

      <section v-else-if="stepIndex === 2" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-semibold text-text-primary">Schritt 3: Positionen</h2>
          <Button variant="secondary" :disabled="isReadOnly" @click="addItem">Position hinzufügen</Button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border-subtle">
                <th class="py-2 px-2 text-left text-xs text-text-secondary">Beschreibung</th>
                <th class="py-2 px-2 text-right text-xs text-text-secondary">Menge</th>
                <th class="py-2 px-2 text-left text-xs text-text-secondary">Einheit</th>
                <th class="py-2 px-2 text-right text-xs text-text-secondary">Preis</th>
                <th class="py-2 px-2 text-right text-xs text-text-secondary">Total</th>
                <th class="py-2 px-2" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, index) in itemRows" :key="item.id || `item-${index}`" class="border-b border-border-subtle">
                <td class="py-2 px-2 min-w-[240px]"><Input v-model="item.description" :disabled="isReadOnly" class="w-full" /></td>
                <td class="py-2 px-2 w-24"><Input v-model.number="item.quantity" :disabled="isReadOnly" type="number" min="0.01" step="0.01" class="w-full text-right" /></td>
                <td class="py-2 px-2 w-24"><Input v-model="item.unit" :disabled="isReadOnly" class="w-full" /></td>
                <td class="py-2 px-2 w-28"><Input v-model.number="item.unit_price" :disabled="isReadOnly" type="number" min="0" step="0.05" class="w-full text-right" /></td>
                <td class="py-2 px-2 w-28 text-right tabular-nums">{{ formatCurrency(Number(item.quantity || 0) * Number(item.unit_price || 0)) }}</td>
                <td class="py-2 px-2 w-12 text-right">
                  <button v-if="!isReadOnly" type="button" class="text-xs text-danger" @click="removeItem(index)">Entfernen</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-else class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-semibold text-text-primary">Schritt 4: Überprüfung</h2>

        <dl class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Kunde</dt>
            <dd class="mt-1 font-medium text-text-primary">{{ customerOptions.find((o) => o.value === form.customer_id)?.label || '—' }}</dd>
          </div>
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Datum / Fällig</dt>
            <dd class="mt-1 font-medium text-text-primary">{{ formatDate(form.date) }} / {{ formatDate(calculatedDueDate) }}</dd>
          </div>
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Positionen</dt>
            <dd class="mt-1 font-medium text-text-primary">{{ itemRows.length }}</dd>
          </div>
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Total</dt>
            <dd class="mt-1 font-medium text-text-primary">{{ formatCurrency(liveTotal) }}</dd>
          </div>
        </dl>
      </section>

      <section class="flex items-center justify-between gap-3">
        <Button variant="secondary" @click="goBack">Zurück</Button>
        <div class="flex items-center gap-2">
          <Button variant="secondary" @click="router.push(backTarget)">Abbrechen</Button>
          <Button v-if="stepIndex < steps.length - 1" :disabled="!canContinue" @click="goNext">Weiter</Button>
          <Button v-else :disabled="saving || isReadOnly" @click="save">{{ saving ? 'Speichert…' : 'Speichern' }}</Button>
        </div>
      </section>
    </template>
  </div>
</template>

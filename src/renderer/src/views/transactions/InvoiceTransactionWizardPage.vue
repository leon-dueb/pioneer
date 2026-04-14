<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { Customer, InvoiceTemplateListItem, Project } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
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
const { showError, showSuccess } = useFeedback()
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

const form = ref({
  customer_id: null as number | null,
  date: new Date().toISOString().split('T')[0],
  description: '',
  notes: '',
  project_id: '',
  currency: 'CHF',
})

const itemRows = ref<InvoiceFormItem[]>([{ description: '', quantity: 1, unit: 'h', unit_price: 0 }])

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

const calculatedDueDate = computed(() => {
  if (!form.value.date) return ''
  const [year, month, day] = form.value.date.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + paymentTermDays.value)
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
})

const canContinue = computed(() => {
  if (stepIndex.value === 0) return true
  if (stepIndex.value === 1) return !!form.value.customer_id && !!form.value.date
  if (stepIndex.value === 2) {
    return itemRows.value.length > 0 && itemRows.value.every((row) => row.description.trim() && Number(row.quantity) > 0 && Number(row.unit_price) >= 0)
  }
  return true
})

const hasUnsavedChanges = computed(() => {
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

const syncInvoiceItems = async (invoiceId: number, rows: InvoiceFormItem[]) => {
  for (const row of rows) {
    await window.api.invoiceItems.create({
      invoice_id: invoiceId,
      description: row.description,
      quantity: Number(row.quantity),
      unit: row.unit || null,
      unit_price: Number(row.unit_price),
    })
  }
}

const save = async () => {
  if (!canContinue.value || saving.value) return

  const cleanItems = itemRows.value.filter((item) => item.description.trim().length > 0)
  if (cleanItems.length === 0) {
    showError('Bitte mindestens eine Position erfassen.')
    return
  }

  try {
    saving.value = true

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
    showSuccess('Rechnungsbuchung gespeichert.')
    await router.push(backTarget.value)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Rechnungsbuchung konnte nicht gespeichert werden: ${message}`)
  } finally {
    saving.value = false
  }
}

const loadDependencies = async () => {
  loading.value = true
  try {
    customers.value = await window.api.customers.list()
    projects.value = await window.api.settings.getActiveProjects()
    templates.value = await window.api.invoiceTemplates.list()
    if (customers.value.length > 0) form.value.customer_id = customers.value[0].id
  } finally {
    loading.value = false
  }
}

loadDependencies()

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
      title="Rechnungsbuchung"
      subtitle="Vorlage, Kundendaten, Positionen und finale Prüfung in einem geführten Ablauf."
    >
      <template #actions>
        <Button variant="secondary" @click="goBack">Zurück</Button>
      </template>
    </PageHeader>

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
        <InputField label="Vorlage">
          <div class="flex gap-2 items-center">
            <div class="flex-1">
              <CustomSelect
                v-model="selectedTemplateFile"
                :options="templateOptions"
                placeholder="Vorlage auswählen…"
              />
            </div>
            <Button variant="secondary" :disabled="!selectedTemplateFile" @click="applyTemplate">Übernehmen</Button>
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
          />
        </InputField>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Datum *">
            <CustomDatePicker v-model="form.date" />
          </InputField>

          <InputField label="Zahlungsziel">
            <select
              v-model.number="paymentTermDays"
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
          <span class="text-sm font-medium text-text-primary">{{ calculatedDueDate }}</span>
        </div>

        <InputField label="Projekt">
          <CustomSelect v-model="form.project_id" :options="projectOptions" />
        </InputField>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Beschreibung">
            <Input v-model="form.description" placeholder="Titel der Rechnung" class="w-full" />
          </InputField>
          <InputField label="Währung">
            <Input v-model="form.currency" class="w-full" />
          </InputField>
        </div>

        <InputField label="Notizen">
          <Textarea v-model="form.notes" rows="3" />
        </InputField>
      </section>

      <section v-else-if="stepIndex === 2" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-semibold text-text-primary">Schritt 3: Positionen</h2>
          <Button variant="secondary" @click="addItem">Position hinzufügen</Button>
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
              <tr v-for="(item, index) in itemRows" :key="`item-${index}`" class="border-b border-border-subtle">
                <td class="py-2 px-2 min-w-[240px]"><Input v-model="item.description" class="w-full" /></td>
                <td class="py-2 px-2 w-24"><Input v-model.number="item.quantity" type="number" min="0.01" step="0.01" class="w-full text-right" /></td>
                <td class="py-2 px-2 w-24"><Input v-model="item.unit" class="w-full" /></td>
                <td class="py-2 px-2 w-28"><Input v-model.number="item.unit_price" type="number" min="0" step="0.05" class="w-full text-right" /></td>
                <td class="py-2 px-2 w-28 text-right tabular-nums">CHF {{ (Number(item.quantity || 0) * Number(item.unit_price || 0)).toFixed(2) }}</td>
                <td class="py-2 px-2 w-12 text-right">
                  <button type="button" class="text-xs text-danger" @click="removeItem(index)">Entfernen</button>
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
            <dd class="mt-1 font-medium text-text-primary">{{ form.date }} / {{ calculatedDueDate }}</dd>
          </div>
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Positionen</dt>
            <dd class="mt-1 font-medium text-text-primary">{{ itemRows.length }}</dd>
          </div>
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Total</dt>
            <dd class="mt-1 font-medium text-text-primary">CHF {{ liveTotal.toFixed(2) }}</dd>
          </div>
        </dl>
      </section>

      <section class="flex items-center justify-between gap-3">
        <Button variant="secondary" @click="goBack">Zurück</Button>
        <div class="flex items-center gap-2">
          <Button variant="secondary" @click="router.push(backTarget)">Abbrechen</Button>
          <Button v-if="stepIndex < steps.length - 1" :disabled="!canContinue" @click="goNext">Weiter</Button>
          <Button v-else :disabled="saving" @click="save">{{ saving ? 'Speichert…' : 'Speichern' }}</Button>
        </div>
      </section>
    </template>
  </div>
</template>

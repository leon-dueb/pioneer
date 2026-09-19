<script setup lang="ts">
// Task 9 (Pioneer refinement): one-page invoice editor, replacing the old 4-step wizard
// (InvoiceTransactionWizardPage.vue is now a thin route wrapper around this component). Saves
// exclusively through `invoices.save` (the atomic saveInvoice service) — never direct
// multi-step invoiceItems.*/invoices.update calls from the renderer.
import { computed, nextTick, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { PhPlus, PhTrash } from '@phosphor-icons/vue'
import type {
  Customer,
  Invoice,
  InvoiceItem,
  InvoiceTemplateListItem,
  Project
} from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { formatCurrency } from '../../lib/formatters'
import {
  canSaveInvoiceEditor,
  cleanInvoiceLines,
  computeInvoiceTotal,
  type InvoiceLineDraft
} from '../../lib/invoice-editor-validation'
import Button from '../ui/button/Button.vue'
import Input from '../ui/input/Input.vue'
import InputField from '../ui/InputField.vue'
import Textarea from '../ui/Textarea.vue'
import CustomSelect from '../ui/CustomSelect.vue'
import CustomDatePicker from '../ui/CustomDatePicker.vue'
import IconButton from '../ui/IconButton.vue'
import Collapsible from '../ui/Collapsible.vue'
import CustomerCreateModal from './CustomerCreateModal.vue'
import type { SelectOption } from '../ui/CustomSelect.vue'

const props = defineProps<{
  /** null = create a new invoice. */
  invoiceId: number | null
  /** sessionStorage key for a time-tracking billing draft (see TimeTracking.vue's
   * convertSelectedToInvoice); only consulted when invoiceId is null. */
  timeDraftKey?: string | null
}>()

const emit = defineEmits<{
  (e: 'saved', invoice: Invoice): void
  (e: 'cancel'): void
}>()

const { showError, showSuccess, showWarning } = useFeedback()
const dialog = useDialog()

const loading = ref(true)
const saving = ref(false)

const customers = ref<Customer[]>([])
const projects = ref<Project[]>([])
const templates = ref<InvoiceTemplateListItem[]>([])
const selectedTemplateFile = ref('')
const showCustomerModal = ref(false)
const currentInvoice = ref<Invoice | null>(null)
const sourceTimeEntryIds = ref<number[]>([])

const form = ref({
  customer_id: null as number | null,
  date: new Date().toISOString().split('T')[0],
  due_date: '' as string,
  description: '',
  notes: '',
  project_id: ''
})

const lines = ref<InvoiceLineDraft[]>([{ description: '', quantity: 1, unit: 'h', unit_price: 0 }])

const isEditMode = computed(() => props.invoiceId !== null)

/** Cancelled invoices must be reopened ("Storno aufheben") first; imported invoices are never
 * edited through this generated-invoice editor at all (saveInvoice would reject them). */
const readOnlyReason = computed<string | null>(() => {
  if (!currentInvoice.value) return null
  if (currentInvoice.value.source === 'imported') {
    return 'Importierte Rechnungen können hier nicht bearbeitet werden — nur importierte Metadaten. PDF ersetzen ist in dieser Ansicht nicht verfügbar.'
  }
  if (currentInvoice.value.status === 'paid') {
    return 'Bezahlte Rechnungen sind schreibgeschützt. Zahlung zuerst rückgängig machen, um sie zu bearbeiten.'
  }
  if (currentInvoice.value.status === 'cancelled') {
    return 'Stornierte Rechnungen sind schreibgeschützt. Storno zuerst aufheben, um sie zu bearbeiten.'
  }
  return null
})
const isReadOnly = computed(() => readOnlyReason.value !== null)

const customerOptions = computed<SelectOption[]>(() =>
  customers.value.map((customer) => ({ value: customer.id, label: customer.name }))
)
const projectOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Kein Projekt' },
  ...projects.value.map((project) => ({ value: project.id, label: project.name }))
])
const templateOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Keine Vorlage' },
  ...templates.value
    .filter((entry) => entry.valid && entry.template)
    .map((entry) => ({ value: entry.fileName, label: entry.template?.name || entry.fileName }))
])

const cleanedLines = computed(() => cleanInvoiceLines(lines.value))
const liveTotal = computed(() => computeInvoiceTotal(cleanedLines.value))

const validation = computed(() =>
  canSaveInvoiceEditor({
    customerId: form.value.customer_id,
    date: form.value.date,
    lines: lines.value
  })
)
const canSave = computed(() => validation.value.ok && !isReadOnly.value)

const addDaysToIso = (isoDate: string, days: number): string => {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + days)
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/** Quick-fill buttons only ever set the field once, on click — the due date itself stays a
 * plain editable input the rest of the time, so a custom date typed in (or loaded from an
 * existing invoice) is never silently snapped back to a 14/30/60-day formula. */
const applyQuickDueDate = (days: number) => {
  if (!form.value.date) return
  form.value.due_date = addDaysToIso(form.value.date, days)
}

const addLine = () => {
  lines.value.push({ description: '', quantity: 1, unit: 'h', unit_price: 0 })
}

const removeLine = (index: number) => {
  if (lines.value.length === 1) {
    lines.value[0] = { description: '', quantity: 1, unit: 'h', unit_price: 0 }
    return
  }
  lines.value.splice(index, 1)
}

const applyTemplate = async () => {
  if (!selectedTemplateFile.value) return

  try {
    const template = await window.api.invoiceTemplates.apply(selectedTemplateFile.value)

    if (template.defaults.title) form.value.description = template.defaults.title
    if (template.defaults.notes) form.value.notes = template.defaults.notes
    if (template.defaults.project_id) form.value.project_id = template.defaults.project_id
    if (template.defaults.customer_id) form.value.customer_id = template.defaults.customer_id
    if (template.defaults.paymentTermDays) {
      applyQuickDueDate(Number(template.defaults.paymentTermDays))
    }

    lines.value =
      template.lineItems.length > 0
        ? template.lineItems.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            unit: item.unit || 'h',
            unit_price: item.unit_price
          }))
        : [{ description: '', quantity: 1, unit: 'h', unit_price: 0 }]
  } catch (error) {
    showError(
      `Vorlage konnte nicht übernommen werden: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

const onCustomerCreated = (customer: Customer) => {
  customers.value = [...customers.value, customer]
  form.value.customer_id = customer.id
  showCustomerModal.value = false
}

let initialSnapshot = ''
const captureSnapshot = () => JSON.stringify({ form: form.value, lines: lines.value })
const hasUnsavedChanges = computed(() => {
  if (isReadOnly.value) return false
  return captureSnapshot() !== initialSnapshot
})

defineExpose({ hasUnsavedChanges })

const applyTimeDraft = async (timeDraftKey: string) => {
  const raw = sessionStorage.getItem(timeDraftKey)
  if (!raw) return

  try {
    const parsed = JSON.parse(raw) as {
      sourceEntryIds?: number[]
      project_id?: string
      items?: Array<{
        description: string
        quantity: number
        unit: string | null
        unit_price: number
      }>
    }

    sourceTimeEntryIds.value = Array.isArray(parsed.sourceEntryIds)
      ? parsed.sourceEntryIds.filter((id) => Number.isInteger(id) && id > 0)
      : []

    if (parsed.project_id) form.value.project_id = parsed.project_id

    if (Array.isArray(parsed.items) && parsed.items.length > 0) {
      lines.value = parsed.items.map((item) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unit: item.unit || 'h',
        unit_price: Number(item.unit_price)
      }))
    }
  } finally {
    sessionStorage.removeItem(timeDraftKey)
  }
}

const loadInvoice = async (id: number) => {
  const invoice = await window.api.invoices.get(id)
  if (!invoice) {
    showError('Rechnung wurde nicht gefunden.')
    emit('cancel')
    return
  }

  currentInvoice.value = invoice
  form.value = {
    customer_id: invoice.customer_id,
    date: invoice.date,
    due_date: invoice.due_date || '',
    description: invoice.description || '',
    notes: invoice.notes || '',
    project_id: invoice.project_id || ''
  }

  if (invoice.source === 'generated') {
    const items = await window.api.invoiceItems.list(invoice.id)
    lines.value =
      items.length > 0
        ? items.map((item: InvoiceItem) => ({
            id: item.id,
            description: item.description,
            quantity: item.quantity,
            unit: item.unit || 'h',
            unit_price: item.unit_price
          }))
        : [{ description: '', quantity: 1, unit: 'h', unit_price: 0 }]
  }
}

const loadDependencies = async () => {
  customers.value = await window.api.customers.list()
  projects.value = await window.api.settings.getActiveProjects()
  templates.value = await window.api.invoiceTemplates.list()
}

const save = async () => {
  if (!canSave.value || saving.value) return

  saving.value = true
  try {
    const savedInvoice = await window.api.invoices.save({
      id: props.invoiceId ?? undefined,
      expectedRevision: currentInvoice.value?.content_revision,
      customer_id: form.value.customer_id!,
      date: form.value.date,
      due_date: form.value.due_date || null,
      description: form.value.description,
      notes: form.value.notes || null,
      project_id: form.value.project_id || null,
      items: cleanedLines.value.map((line) => ({
        id: line.id,
        description: line.description,
        quantity: Number(line.quantity),
        unit: line.unit,
        unit_price: Number(line.unit_price)
      })),
      timeEntryIds: sourceTimeEntryIds.value.length > 0 ? sourceTimeEntryIds.value : undefined
    })

    // A sent invoice already has a PDF; refresh it so date/amount/item edits aren't left stale
    // on disk (design spec: "editing an unpaid generated invoice's price/items ... refreshes the
    // PDF automatically"). No-op for drafts. The edit itself is already saved, so a PDF failure
    // here is a warning, not a save failure — InvoiceDocumentActions offers its own retry.
    try {
      await window.api.invoices.regenerateIfSent(savedInvoice.id)
    } catch (pdfError) {
      showWarning(
        `Rechnung gespeichert, aber die PDF konnte nicht neu erzeugt werden: ${pdfError instanceof Error ? pdfError.message : String(pdfError)}`
      )
    }

    showSuccess(isEditMode.value ? 'Rechnung gespeichert.' : 'Rechnung erstellt.')
    initialSnapshot = captureSnapshot()
    emit('saved', savedInvoice)
  } catch (error) {
    showError(
      `Rechnung konnte nicht gespeichert werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (props.invoiceId !== null) {
      await loadInvoice(props.invoiceId)
    } else if (props.timeDraftKey) {
      await applyTimeDraft(props.timeDraftKey)
    }
    await nextTick()
    initialSnapshot = captureSnapshot()
  } catch (error) {
    showError(
      `Rechnung konnte nicht geladen werden: ${error instanceof Error ? error.message : String(error)}`
    )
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
    variant: 'danger'
  })
})
</script>

<template>
  <div class="space-y-6">
    <div v-if="loading" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
      <p class="text-sm text-text-muted">Daten werden geladen…</p>
    </div>

    <template v-else>
      <div
        v-if="readOnlyReason"
        class="rounded-lg border border-warning bg-warning-bg px-4 py-3 text-sm text-warning"
      >
        {{ readOnlyReason }}
      </div>

      <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-sm font-semibold text-text-primary">Kunde &amp; Rechnungsdaten</h2>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Kunde" required>
            <CustomSelect
              v-model="form.customer_id"
              :options="customerOptions"
              placeholder="Kunde auswählen…"
              :searchable="customerOptions.length > 5"
              add-label="Neuer Kunde…"
              :disabled="isReadOnly"
              @add="showCustomerModal = true"
            />
          </InputField>

          <InputField label="Datum" required>
            <CustomDatePicker v-model="form.date" :disabled="isReadOnly" />
          </InputField>
        </div>

        <InputField
          label="Fällig am"
          hint="Individuell anpassbar — die Schnellwahl füllt das Feld nur einmalig."
        >
          <div class="flex flex-col md:flex-row gap-2 md:items-center">
            <CustomDatePicker v-model="form.due_date" clearable :disabled="isReadOnly" />
            <div class="flex gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                :disabled="isReadOnly"
                @click="applyQuickDueDate(14)"
                >14 Tage</Button
              >
              <Button
                variant="secondary"
                size="sm"
                :disabled="isReadOnly"
                @click="applyQuickDueDate(30)"
                >30 Tage</Button
              >
              <Button
                variant="secondary"
                size="sm"
                :disabled="isReadOnly"
                @click="applyQuickDueDate(60)"
                >60 Tage</Button
              >
            </div>
          </div>
        </InputField>

        <InputField label="Projekt (optional)">
          <CustomSelect
            v-model="form.project_id"
            :options="projectOptions"
            :disabled="isReadOnly"
          />
        </InputField>

        <InputField label="Beschreibung (optional)">
          <Input
            v-model="form.description"
            placeholder="Titel der Rechnung"
            class="w-full"
            :disabled="isReadOnly"
          />
        </InputField>

        <InputField label="Notizen (optional)">
          <Textarea v-model="form.notes" rows="3" :disabled="isReadOnly" />
        </InputField>
      </section>

      <Collapsible
        v-if="templateOptions.length > 1"
        title="Vorlage anwenden (optional)"
        subtitle="Überschreibt Kunde, Beschreibung, Notizen, Projekt und Positionen mit den Vorlagenwerten."
        :default-open="false"
        :disabled="isReadOnly"
      >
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
            :disabled="!selectedTemplateFile || isReadOnly"
            @click="applyTemplate"
          >
            Übernehmen
          </Button>
        </div>
      </Collapsible>

      <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-text-primary">Positionen</h2>
          <Button variant="secondary" size="sm" :disabled="isReadOnly" @click="addLine">
            <PhPlus :size="14" class="mr-1" />
            Position hinzufügen
          </Button>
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
              <tr
                v-for="(line, index) in lines"
                :key="line.id || `line-${index}`"
                class="border-b border-border-subtle"
              >
                <td class="py-2 px-2 min-w-[220px]">
                  <Input
                    v-model="line.description"
                    :disabled="isReadOnly"
                    class="w-full"
                    placeholder="z.B. Konzept und Implementierung"
                  />
                </td>
                <td class="py-2 px-2 w-24">
                  <Input
                    v-model.number="line.quantity"
                    :disabled="isReadOnly"
                    type="number"
                    min="0.01"
                    step="0.01"
                    class="w-full text-right"
                  />
                </td>
                <td class="py-2 px-2 w-20">
                  <Input
                    :model-value="line.unit ?? ''"
                    @update:model-value="line.unit = String($event ?? '')"
                    :disabled="isReadOnly"
                    class="w-full"
                  />
                </td>
                <td class="py-2 px-2 w-28">
                  <Input
                    v-model.number="line.unit_price"
                    :disabled="isReadOnly"
                    type="number"
                    min="0"
                    step="0.05"
                    class="w-full text-right"
                  />
                </td>
                <td class="py-2 px-2 w-28 text-right tabular-nums text-text-primary">
                  {{ formatCurrency(Number(line.quantity || 0) * Number(line.unit_price || 0)) }}
                </td>
                <td class="py-2 px-2 w-10 text-right">
                  <IconButton
                    :icon="PhTrash"
                    label="Position entfernen"
                    variant="danger"
                    :disabled="isReadOnly"
                    @click="removeLine(index)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p class="text-xs text-text-muted">
          Nullpreis-Positionen (z.B. informative Zeilen) sind erlaubt — das Total muss aber positiv
          sein.
        </p>

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
          <span class="text-sm text-text-muted">Total</span>
          <span class="text-lg font-semibold tabular-nums text-text-primary">{{
            formatCurrency(liveTotal)
          }}</span>
        </div>
      </section>

      <section class="flex items-center justify-between gap-3">
        <p v-if="!validation.ok" class="text-sm text-danger">{{ validation.reason }}</p>
        <span v-else />
        <div class="flex items-center gap-2">
          <Button variant="secondary" @click="emit('cancel')">Abbrechen</Button>
          <Button :disabled="!canSave || saving" @click="save">{{
            saving ? 'Speichert…' : 'Speichern'
          }}</Button>
        </div>
      </section>
    </template>

    <CustomerCreateModal
      :open="showCustomerModal"
      @close="showCustomerModal = false"
      @created="onCustomerCreated"
    />
  </div>
</template>

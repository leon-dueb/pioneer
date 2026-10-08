<script setup lang="ts">
// Creates or edits an invoice template (Vorlage) in a sheet: a small record, so no full page.
import { computed, nextTick, ref, watch } from 'vue'
import { PhPlus, PhX } from '@phosphor-icons/vue'
import type {
  Customer,
  InvoiceTemplateCreateInput,
  InvoiceTemplateListItem,
  Project
} from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { selectableCustomers } from '../../lib/customer-options'
import { formatAmount } from '../../lib/formatters'
import Sheet from '../ui/Sheet.vue'
import Button from '../ui/Button.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Textarea from '../ui/Textarea.vue'
import Combobox from '../ui/Combobox.vue'
import Select, { type SelectOption } from '../ui/Select.vue'
import IconButton from '../ui/IconButton.vue'
import { errorMessage } from '../../lib/error-message'

const props = defineProps<{
  /** The template to edit; null creates a new one. */
  entry: InvoiceTemplateListItem | null
  customers: Customer[]
  projects: Project[]
}>()

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  saved: [fileName: string]
  delete: [entry: InvoiceTemplateListItem]
}>()

const { showError, showSuccess } = useFeedback()
const saving = ref(false)
const lineRows = ref<HTMLElement | null>(null)

type Line = InvoiceTemplateCreateInput['lineItems'][number]
const emptyLine = (): Line => ({ description: '', quantity: 1, unit: 'h', unit_price: 0 })

function blank(): InvoiceTemplateCreateInput {
  return {
    name: '',
    description: null,
    defaults: {
      title: null,
      notes: null,
      paymentTermDays: 30,
      currency: 'CHF',
      project_id: null,
      customer_id: null
    },
    lineItems: [emptyLine()]
  }
}

const form = ref<InvoiceTemplateCreateInput>(blank())

watch(open, (isOpen) => {
  if (!isOpen) return
  const template = props.entry?.template
  form.value = template
    ? {
        name: template.name,
        description: template.description,
        defaults: { ...template.defaults },
        lineItems:
          template.lineItems.length > 0
            ? template.lineItems.map((item) => ({ ...item }))
            : [emptyLine()]
      }
    : blank()
})

const customerOptions = computed<SelectOption[]>(() =>
  selectableCustomers(props.customers, props.entry?.template?.defaults.customer_id).map((c) => ({
    value: c.id,
    label: c.name
  }))
)
const projectOptions = computed<SelectOption[]>(() => [
  { value: null, label: 'Kein Projekt' },
  ...props.projects.map((project) => ({ value: project.id, label: project.name }))
])

const payload = computed<InvoiceTemplateCreateInput>(() => ({
  name: form.value.name.trim(),
  description: form.value.description?.trim() || null,
  defaults: {
    title: form.value.defaults.title?.trim() || null,
    notes: form.value.defaults.notes?.trim() || null,
    paymentTermDays: Number(form.value.defaults.paymentTermDays) || 30,
    currency: form.value.defaults.currency || 'CHF',
    project_id: form.value.defaults.project_id || null,
    customer_id: form.value.defaults.customer_id || null
  },
  lineItems: form.value.lineItems
    .map((line) => ({
      description: line.description.trim(),
      quantity: Number(line.quantity),
      unit: line.unit ? String(line.unit) : null,
      unit_price: Number(line.unit_price)
    }))
    .filter((line) => line.description.length > 0)
}))

const missing = computed(() => {
  if (!payload.value.name) return 'Gib der Vorlage einen Namen.'
  if (!payload.value.defaults.customer_id) return 'Wähl einen Kunden für die Vorlage.'
  return null
})

const total = computed(() =>
  payload.value.lineItems.reduce((sum, line) => sum + line.quantity * line.unit_price, 0)
)

async function focusLine(index: number): Promise<void> {
  await nextTick()
  lineRows.value?.querySelectorAll<HTMLInputElement>('input[data-line-description]')[index]?.focus()
}

function addLine(): void {
  form.value.lineItems.push(emptyLine())
  void focusLine(form.value.lineItems.length - 1)
}

function removeLine(index: number): void {
  if (form.value.lineItems.length === 1) form.value.lineItems[0] = emptyLine()
  else form.value.lineItems.splice(index, 1)
  void focusLine(Math.max(0, index - 1))
}

function onLineKeydown(event: KeyboardEvent, index: number): void {
  if (event.key === 'Backspace' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    removeLine(index)
  } else if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault()
    if (index === form.value.lineItems.length - 1) addLine()
    else void focusLine(index + 1)
  }
}

function setCustomer(value: string | number | null): void {
  form.value.defaults.customer_id = value === null ? null : Number(value)
}

async function save(): Promise<void> {
  if (missing.value || saving.value) return
  saving.value = true
  try {
    const fileName = props.entry
      ? (await window.api.invoiceTemplates.update(props.entry.fileName, payload.value)).fileName
      : (await window.api.invoiceTemplates.create(payload.value)).fileName
    showSuccess(props.entry ? 'Vorlage gespeichert.' : 'Vorlage erstellt.')
    open.value = false
    emit('saved', fileName)
  } catch (error) {
    showError(`Vorlage konnte nicht gespeichert werden: ${errorMessage(error)}`)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Sheet
    :open="open"
    :title="entry ? 'Vorlage bearbeiten' : 'Neue Vorlage'"
    description="Füllt neue Rechnungen mit Kunde, Betreff, Positionen und Zahlungsfrist."
    @update:open="open = $event"
  >
    <form id="template-sheet-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
      <Field label="Name" required>
        <Input v-model="form.name" placeholder="z.B. Monatliche Betreuung" data-autofocus />
      </Field>
      <Field label="Kunde" required>
        <Combobox
          :model-value="form.defaults.customer_id"
          :options="customerOptions"
          placeholder="Kunde suchen…"
          @update:model-value="setCustomer"
        />
      </Field>
      <Field label="Wofür">
        <Input
          :model-value="form.description ?? ''"
          placeholder="Eine Zeile für dich"
          @update:model-value="form.description = $event"
        />
      </Field>

      <h3 class="pt-2 text-heading font-semibold text-ink">Rechnung</h3>
      <Field label="Betreff">
        <Input
          :model-value="form.defaults.title ?? ''"
          @update:model-value="form.defaults.title = $event"
        />
      </Field>
      <div class="grid grid-cols-2 gap-4">
        <Field label="Zahlungsfrist in Tagen">
          <Input v-model.number="form.defaults.paymentTermDays" type="number" min="1" />
        </Field>
        <Field label="Projekt">
          <Select
            :model-value="form.defaults.project_id"
            :options="projectOptions"
            @update:model-value="form.defaults.project_id = $event === null ? null : String($event)"
          />
        </Field>
      </div>
      <Field label="Notizen">
        <Textarea
          :model-value="form.defaults.notes ?? ''"
          rows="2"
          @update:model-value="form.defaults.notes = $event"
        />
      </Field>

      <div class="flex items-baseline justify-between pt-2">
        <h3 class="text-heading font-semibold text-ink">Positionen</h3>
        <p class="text-small text-ink-2 tabular">
          Total <span class="font-semibold text-ink">CHF {{ formatAmount(total) }}</span>
        </p>
      </div>
      <div ref="lineRows" class="flex flex-col gap-2">
        <div
          v-for="(line, index) in form.lineItems"
          :key="index"
          class="template-line"
          role="group"
          :aria-label="`Position ${index + 1}`"
          @keydown="onLineKeydown($event, index)"
        >
          <Input
            v-model="line.description"
            data-line-description
            aria-label="Beschreibung"
            placeholder="Beschreibung"
            class="template-line-description"
          />
          <Input
            v-model.number="line.quantity"
            aria-label="Menge"
            type="number"
            step="0.25"
            class="text-right tabular"
          />
          <Input
            :model-value="line.unit ?? ''"
            aria-label="Einheit"
            @update:model-value="line.unit = $event || null"
          />
          <Input
            v-model.number="line.unit_price"
            aria-label="Preis CHF"
            type="number"
            step="0.05"
            class="text-right tabular"
          />
          <IconButton
            :icon="PhX"
            label="Position entfernen"
            size="sm"
            variant="danger"
            tabindex="-1"
            @click="removeLine(index)"
          />
        </div>
      </div>
      <Button variant="ghost" size="sm" :icon="PhPlus" class="self-start" @click="addLine">
        Position hinzufügen
      </Button>
      <p v-if="missing" class="text-small text-ink-2" role="status">{{ missing }}</p>
    </form>

    <template #footer>
      <Button v-if="entry" variant="ghost" class="mr-auto" @click="emit('delete', entry)">
        Löschen
      </Button>
      <Button variant="ghost" @click="open = false">Abbrechen</Button>
      <Button
        variant="signal"
        type="submit"
        form="template-sheet-form"
        :disabled="!!missing"
        :loading="saving"
      >
        {{ entry ? 'Speichern' : 'Vorlage erstellen' }}
      </Button>
    </template>
  </Sheet>
</template>

<style scoped>
.template-line {
  display: grid;
  grid-template-columns:
    minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.5fr)
    var(--size-control-sm);
  gap: var(--space-2);
  align-items: center;
}

/* The description takes its own row; Menge, Einheit and Preis share the next. */
.template-line > :first-child {
  grid-column: 1 / -1;
}
</style>

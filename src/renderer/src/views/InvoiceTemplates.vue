<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { PhPencilSimple, PhPlus, PhTrash } from '@phosphor-icons/vue'
import type {
  Customer,
  InvoiceTemplateCreateInput,
  InvoiceTemplateItemInput,
  InvoiceTemplateListItem,
  Project
} from '../../../shared/types'
import { useInvoiceTemplates } from '../composables/useInvoiceTemplates'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import { formatCurrency } from '../lib/formatters'
import Button from '../components/ui/Button.vue'
import Dialog from '../components/ui/Dialog.vue'
import PageShell from '../components/ui/PageShell.vue'
import IncomeTabs from '../components/invoices/IncomeTabs.vue'
import Select from '../components/ui/Select.vue'
import type { SelectOption } from '../components/ui/Select.vue'
import { refreshTrashCount } from '../composables/useTrashCount'

const { templates, loading, load } = useInvoiceTemplates()
const { showError, showSuccess, showInfo } = useFeedback()
const dialog = useDialog()

const projects = ref<Project[]>([])
const customers = ref<Customer[]>([])
const selectedFile = ref<string | null>(null)
const isModalOpen = ref(false)
const editingFileName = ref<string | null>(null)

const form = ref<InvoiceTemplateCreateInput>({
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
  lineItems: [{ description: '', quantity: 1, unit: 'h', unit_price: 0 }]
})

const customerById = computed(() => {
  const map = new Map<number, Customer>()
  for (const customer of customers.value) map.set(customer.id, customer)
  return map
})

const customerOptions = computed<SelectOption[]>(() =>
  customers.value.map((customer) => ({ value: customer.id, label: customer.name }))
)
const projectOptions = computed<SelectOption[]>(() => [
  { value: null, label: 'Kein Projekt' },
  ...projects.value.map((project) => ({ value: project.id, label: project.name }))
])

// Select emits the widened `string | number | null`; narrow back to the defaults' types.
const setCustomer = (value: string | number | null): void => {
  form.value.defaults.customer_id = value === null ? null : Number(value)
}
const setProject = (value: string | number | null): void => {
  form.value.defaults.project_id = value === null ? null : String(value)
}

const validTemplates = computed(() =>
  templates.value.filter((entry) => entry.valid && entry.template)
)
const invalidTemplates = computed(() => templates.value.filter((entry) => !entry.valid))
const templatesWithCustomer = computed(
  () => validTemplates.value.filter((entry) => entry.template?.defaults.customer_id).length
)
const selectedTemplate = computed(
  () => validTemplates.value.find((entry) => entry.fileName === selectedFile.value) ?? null
)

const resetForm = (): void => {
  editingFileName.value = null
  form.value = {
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
    lineItems: [{ description: '', quantity: 1, unit: 'h', unit_price: 0 }]
  }
}

const openCreate = (): void => {
  resetForm()
  isModalOpen.value = true
}

const openEdit = (entry: InvoiceTemplateListItem): void => {
  if (!entry.template) return

  editingFileName.value = entry.fileName
  form.value = {
    name: entry.template.name,
    description: entry.template.description,
    defaults: {
      title: entry.template.defaults.title,
      notes: entry.template.defaults.notes,
      paymentTermDays: entry.template.defaults.paymentTermDays,
      currency: entry.template.defaults.currency,
      project_id: entry.template.defaults.project_id,
      customer_id: entry.template.defaults.customer_id
    },
    lineItems:
      entry.template.lineItems.length > 0
        ? entry.template.lineItems.map((item) => ({ ...item }))
        : [{ description: '', quantity: 1, unit: 'h', unit_price: 0 }]
  }
  isModalOpen.value = true
}

const addLine = (): void => {
  form.value.lineItems.push({ description: '', quantity: 1, unit: 'h', unit_price: 0 })
}

const removeLine = (index: number): void => {
  if (form.value.lineItems.length === 1) {
    form.value.lineItems[0] = { description: '', quantity: 1, unit: 'h', unit_price: 0 }
    return
  }
  form.value.lineItems.splice(index, 1)
}

const normalizedPayload = computed<InvoiceTemplateCreateInput>(() => {
  const lineItems: InvoiceTemplateItemInput[] = form.value.lineItems
    .map((line) => ({
      description: line.description.trim(),
      quantity: Number(line.quantity),
      unit: line.unit ? String(line.unit) : null,
      unit_price: Number(line.unit_price)
    }))
    .filter((line) => line.description.length > 0)

  return {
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
    lineItems
  }
})

const saveTemplate = async (): Promise<void> => {
  if (!normalizedPayload.value.name) {
    showError('Name ist erforderlich.')
    return
  }

  if (!normalizedPayload.value.defaults.customer_id) {
    showError('Bitte einen Kunden für die Vorlage wählen.')
    return
  }

  try {
    if (editingFileName.value) {
      await window.api.invoiceTemplates.update(editingFileName.value, normalizedPayload.value)
      showSuccess('Vorlage aktualisiert.')
    } else {
      const created = await window.api.invoiceTemplates.create(normalizedPayload.value)
      selectedFile.value = created.fileName
      showSuccess('Vorlage erstellt.')
    }

    isModalOpen.value = false
    resetForm()
    await load()
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  }
}

const deleteTemplate = async (fileName: string): Promise<void> => {
  const confirmed = await dialog.confirm({
    title: 'Vorlage löschen',
    message: 'Soll die Vorlage wirklich gelöscht werden?',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!confirmed) return

  try {
    await window.api.invoiceTemplates.delete(fileName)
    void refreshTrashCount()
    if (selectedFile.value === fileName) {
      selectedFile.value = null
    }
    showInfo('Vorlage gelöscht.')
    await load()
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  }
}

onMounted(async () => {
  try {
    projects.value = await window.api.settings.getProjects()
    customers.value = await window.api.customers.list()
  } catch (error) {
    showError(
      `Stammdaten konnten nicht geladen werden: ${error instanceof Error ? error.message : String(error)}`
    )
  }
})

watch(
  validTemplates,
  (entries) => {
    if (!selectedFile.value && entries.length > 0) {
      selectedFile.value = entries[0].fileName
    }
  },
  { immediate: true }
)
</script>

<template>
  <PageShell
    title="Einnahmen"
    subtitle="Bausteine für wiederkehrende Rechnungen mit Kunde, Standardtexten und Positionen."
  >
    <template #tabs>
      <IncomeTabs />
    </template>
    <template #actions>
      <Button variant="signal" @click="openCreate">
        <PhPlus :size="15" class="mr-1" />
        Neue Vorlage
      </Button>
    </template>

    <section class="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div class="metric-card">
        <div class="metric-label">Gültige Vorlagen</div>
        <div class="metric-value">{{ validTemplates.length }}</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Mit Kunde verknüpft</div>
        <div class="metric-value">{{ templatesWithCustomer }}</div>
      </div>
      <div class="metric-card danger">
        <div class="metric-label">Ungültige Dateien</div>
        <div class="metric-value">{{ invalidTemplates.length }}</div>
      </div>
    </section>

    <section class="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-6 min-h-[420px]">
      <div class="bg-surface border border-line rounded-md p-3">
        <div class="text-label text-ink-3 px-2 pb-2">Vorlagenliste</div>
        <div class="space-y-1 max-h-[620px] overflow-y-auto pr-1">
          <button
            v-for="entry in validTemplates"
            :key="entry.fileName"
            class="w-full text-left rounded-md border px-3 py-2.5 transition-colors"
            :class="
              entry.fileName === selectedFile
                ? 'border-signal-text bg-signal-wash'
                : 'border-line-subtle hover:border-line'
            "
            @click="selectedFile = entry.fileName"
          >
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-small font-semibold text-ink">
                  {{ entry.template?.name }}
                </div>
                <div class="text-label text-ink-3">{{ entry.fileName }}</div>
              </div>
              <div class="text-label text-ink-3">
                {{ entry.template?.lineItems.length || 0 }} Pos.
              </div>
            </div>
            <div class="mt-1.5 text-label text-ink-2">
              Kunde:
              {{
                entry.template?.defaults.customer_id
                  ? customerById.get(entry.template?.defaults.customer_id)?.name || 'Unbekannt'
                  : 'Fehlt'
              }}
            </div>
          </button>
          <div
            v-if="!loading && validTemplates.length === 0"
            class="text-small text-ink-3 px-2 py-6"
          >
            Noch keine gültigen Vorlagen vorhanden.
          </div>
        </div>
      </div>

      <div class="bg-surface border border-line rounded-md p-5">
        <template v-if="selectedTemplate?.template">
          <div class="flex items-start justify-between gap-3 pb-4 border-b border-line-subtle">
            <div>
              <h2 class="text-heading font-semibold text-ink">
                {{ selectedTemplate.template.name }}
              </h2>
              <p class="text-small text-ink-2 mt-1">
                {{ selectedTemplate.template.description || 'Keine Beschreibung.' }}
              </p>
            </div>
            <div class="inline-flex items-center gap-1">
              <Button variant="ghost" size="sm" @click="openEdit(selectedTemplate)">
                <PhPencilSimple :size="14" class="mr-1" />
                Bearbeiten
              </Button>
              <Button
                variant="ghost"
                size="sm"
                class="text-negative"
                @click="deleteTemplate(selectedTemplate.fileName)"
              >
                <PhTrash :size="14" class="mr-1" />
                Löschen
              </Button>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
            <div class="detail-box">
              <div class="detail-label">Kunde</div>
              <div class="detail-value">
                {{
                  selectedTemplate.template.defaults.customer_id
                    ? customerById.get(selectedTemplate.template.defaults.customer_id)?.name ||
                      'Unbekannt'
                    : 'Nicht gesetzt'
                }}
              </div>
            </div>
            <div class="detail-box">
              <div class="detail-label">Projekt</div>
              <div class="detail-value">
                {{ selectedTemplate.template.defaults.project_id || 'Kein Projekt' }}
              </div>
            </div>
            <div class="detail-box">
              <div class="detail-label">Zahlungsfrist</div>
              <div class="detail-value">
                {{ selectedTemplate.template.defaults.paymentTermDays }} Tage
              </div>
            </div>
          </div>

          <div class="mt-5 space-y-2">
            <div class="text-label text-ink-3">Positionen</div>
            <div class="border border-line-subtle rounded-md overflow-hidden">
              <table class="w-full text-small">
                <thead class="bg-hover">
                  <tr>
                    <th class="th">Beschreibung</th>
                    <th class="th text-right">Menge</th>
                    <th class="th">Einheit</th>
                    <th class="th text-right">Preis</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(line, idx) in selectedTemplate.template.lineItems"
                    :key="idx"
                    class="border-b border-line-subtle last:border-b-0"
                  >
                    <td class="td">{{ line.description }}</td>
                    <td class="td text-right tabular-nums">{{ line.quantity }}</td>
                    <td class="td">{{ line.unit || '—' }}</td>
                    <td class="td text-right tabular-nums">
                      {{ formatCurrency(line.unit_price) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>

        <div v-else class="h-full flex items-center justify-center text-small text-ink-3">
          Vorlage links auswählen, um Details zu sehen.
        </div>
      </div>
    </section>

    <section
      v-if="invalidTemplates.length > 0"
      class="bg-caution-wash border border-caution/30 rounded-md p-4"
    >
      <h3 class="text-small font-semibold text-caution mb-2">Ungültige Vorlagendateien</h3>
      <ul class="space-y-1 text-label text-caution">
        <li v-for="entry in invalidTemplates" :key="entry.fileName">
          {{ entry.fileName }}: {{ entry.error }}
        </li>
      </ul>
    </section>

    <Dialog
      :open="isModalOpen"
      :title="editingFileName ? 'Vorlage bearbeiten' : 'Neue Vorlage'"
      size="lg"
      @close="isModalOpen = false"
    >
      <template #body>
        <div class="space-y-5">
          <section>
            <h3 class="section-title">Basis</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label class="label">Name *</label>
                <input
                  v-model="form.name"
                  class="input-base"
                  placeholder="z.B. Monatliche Betreuung"
                />
              </div>
              <div>
                <label class="label" for="template-customer">Kunde *</label>
                <Select
                  id="template-customer"
                  :model-value="form.defaults.customer_id"
                  :options="customerOptions"
                  placeholder="Kunde wählen"
                  @update:model-value="setCustomer"
                />
              </div>
              <div class="md:col-span-2">
                <label class="label">Beschreibung</label>
                <input
                  v-model="form.description"
                  class="input-base"
                  placeholder="Wofür diese Vorlage gedacht ist"
                />
              </div>
            </div>
          </section>

          <section>
            <h3 class="section-title">Rechnungs-Defaults</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label class="label">Titel</label>
                <input v-model="form.defaults.title" class="input-base" />
              </div>
              <div>
                <label class="label">Währung</label>
                <input v-model="form.defaults.currency" class="input-base" />
              </div>
              <div>
                <label class="label">Zahlungsfrist (Tage)</label>
                <input
                  v-model.number="form.defaults.paymentTermDays"
                  type="number"
                  min="1"
                  class="input-base"
                />
              </div>
              <div>
                <label class="label" for="template-project">Projekt (optional)</label>
                <Select
                  id="template-project"
                  :model-value="form.defaults.project_id"
                  :options="projectOptions"
                  @update:model-value="setProject"
                />
              </div>
              <div class="md:col-span-2">
                <label class="label">Standard-Notiz</label>
                <textarea v-model="form.defaults.notes" rows="3" class="input-base w-full" />
              </div>
            </div>
          </section>

          <section>
            <div class="flex justify-between items-center mb-2">
              <h3 class="section-title mb-0">Positionen</h3>
              <Button variant="ghost" size="sm" @click="addLine">
                <PhPlus :size="14" class="mr-1" />
                Position
              </Button>
            </div>
            <div class="space-y-2">
              <div
                v-for="(line, idx) in form.lineItems"
                :key="idx"
                class="grid grid-cols-12 gap-2 items-center"
              >
                <input
                  v-model="line.description"
                  class="input-base col-span-5"
                  placeholder="Beschreibung"
                />
                <input
                  v-model.number="line.quantity"
                  type="number"
                  min="0.01"
                  step="0.01"
                  class="input-base col-span-2"
                  placeholder="Menge"
                />
                <input v-model="line.unit" class="input-base col-span-2" placeholder="Einheit" />
                <input
                  v-model.number="line.unit_price"
                  type="number"
                  min="0"
                  step="0.01"
                  class="input-base col-span-2"
                  placeholder="Preis"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  class="col-span-1 text-negative"
                  @click="removeLine(idx)"
                >
                  <PhTrash :size="14" />
                </Button>
              </div>
            </div>
          </section>
        </div>
      </template>
      <template #footer>
        <Button variant="ghost" @click="isModalOpen = false">Abbrechen</Button>
        <Button variant="signal" @click="saveTemplate">Speichern</Button>
      </template>
    </Dialog>
  </PageShell>
</template>

<style scoped>
.metric-card {
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px;
  background: var(--bg-surface);
}

.metric-card.danger {
  border-color: color-mix(in srgb, var(--negative) 25%, var(--line));
}

.metric-label {
  font-size: 12px;
  color: var(--ink-2);
}

.metric-value {
  font-size: 22px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.15;
}

.detail-box {
  border: 1px solid var(--line-subtle);
  border-radius: 10px;
  padding: 10px 12px;
  background: var(--bg-canvas);
}

.detail-label {
  font-size: 11px;
  letter-spacing: 0.03em;
  color: var(--ink-3);
}

.detail-value {
  margin-top: 3px;
  font-size: 13px;
  color: var(--ink);
  font-weight: 600;
}

.th {
  padding: 10px 12px;
  text-align: left;
  font-size: 12px;
  color: var(--ink-2);
  border-bottom: 1px solid var(--line);
}

.td {
  padding: 10px 12px;
}

.section-title {
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--ink-3);
  font-weight: 700;
  margin-bottom: 8px;
}

.label {
  display: block;
  font-size: 12px;
  color: var(--ink-2);
  margin-bottom: 4px;
}

.input-base {
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg-surface);
  color: var(--ink);
  padding: 0 10px;
  width: 100%;
}

textarea.input-base {
  height: auto;
  padding: 8px 10px;
}
</style>

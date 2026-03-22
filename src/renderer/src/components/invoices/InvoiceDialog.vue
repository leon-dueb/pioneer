<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus, Trash2 } from 'lucide-vue-next'
import Button from '../ui/button/Button.vue'
import Input from '../ui/input/Input.vue'
import Modal from '../ui/Modal.vue'
import InputField from '../ui/InputField.vue'
import Select from '../ui/Select.vue'
import Textarea from '../ui/Textarea.vue'
import type { Customer, Invoice, InvoiceItem, Project } from '../../../../shared/types'

type InvoiceFormItem = {
  id?: number
  description: string
  quantity: number
  unit: string
  unit_price: number
}

const props = defineProps<{
  invoice: Invoice | null
  customers: Customer[]
  projects: Project[]
  items: InvoiceItem[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', payload: {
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
  }): void
  (e: 'delete', id: number): void
}>()

const form = ref({
  customer_id: 0,
  date: new Date().toISOString().split('T')[0],
  notes: '',
  project_id: '',
  currency: 'CHF',
})
const paymentTermDays = ref<14 | 30>(30)

const itemRows = ref<InvoiceFormItem[]>([])
const isReadOnly = computed(() => props.invoice?.status === 'paid')

watch(
  () => props.invoice,
  (invoice) => {
    if (!invoice) {
      form.value = {
        customer_id: props.customers[0]?.id ?? 0,
        date: new Date().toISOString().split('T')[0],
        notes: '',
        project_id: '',
        currency: 'CHF',
      }
      paymentTermDays.value = 30
      return
    }

    const plus14 = addDaysToIso(invoice.date, 14)
    paymentTermDays.value = plus14 === (invoice.due_date || '') ? 14 : 30

    form.value = {
      customer_id: invoice.customer_id,
      date: invoice.date,
      notes: invoice.notes || '',
      project_id: invoice.project_id || '',
      currency: invoice.currency || 'CHF',
    }
  },
  { immediate: true }
)

watch(
  () => props.items,
  (items) => {
    if (!items.length) {
      itemRows.value = [{ description: '', quantity: 1, unit: '', unit_price: 0 }]
      return
    }
    itemRows.value = items.map((item) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      unit: item.unit || '',
      unit_price: item.unit_price,
    }))
  },
  { immediate: true }
)

const isValid = computed(() => {
  if (!form.value.customer_id || !form.value.date) return false
  return itemRows.value.every(
    (item) =>
      item.description.trim() &&
      Number(item.quantity) > 0 &&
      Number(item.unit_price) >= 0
  )
})

const liveTotal = computed(() =>
  itemRows.value.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0),
    0
  )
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

const save = () => {
  if (!isValid.value || isReadOnly.value) return
  emit('save', {
    invoice: {
      id: props.invoice?.id,
      customer_id: Number(form.value.customer_id),
      date: form.value.date,
      due_date: calculatedDueDate.value || null,
      notes: form.value.notes || null,
      project_id: form.value.project_id || null,
      currency: form.value.currency || 'CHF',
    },
    items: itemRows.value.map((item) => ({
      id: item.id,
      description: item.description.trim(),
      quantity: Number(item.quantity),
      unit: item.unit.trim(),
      unit_price: Number(item.unit_price),
    })),
  })
}
</script>

<template>
  <Modal
    :open="true"
    size="xl"
    @close="emit('close')"
  >
    <template #title>
      <div>
        <h2 class="text-base font-semibold text-text-primary">
          {{ invoice?.id ? `Rechnung ${invoice.number}` : 'Neue Rechnung' }}
        </h2>
        <p v-if="invoice" class="text-xs text-text-muted mt-0.5">Status: {{ invoice.status }}</p>
      </div>
    </template>

    <template #body>
      <div class="space-y-6">
        <!-- Meta fields -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Kunde">
            <Select v-model="form.customer_id" :disabled="isReadOnly" data-autofocus>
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
            <Input v-model="form.date" type="date" :disabled="isReadOnly" class="w-full" />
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
          <Textarea
            v-model="form.notes"
            :disabled="isReadOnly"
            placeholder="Zusätzliche Hinweise"
            rows="3"
          />
        </InputField>

        <!-- Line items -->
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold text-text-secondary uppercase tracking-wider">
              Positionen
            </h3>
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
                      class="p-1 rounded text-text-muted hover:text-danger hover:bg-danger-bg transition-colors duration-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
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

          <div class="text-right text-sm font-semibold text-text-primary tabular-nums">
            Total:
            <span class="text-success ml-1">{{ liveTotal.toFixed(2) }} CHF</span>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <Button
        v-if="invoice?.id && !isReadOnly"
        variant="danger"
        size="sm"
        @click="emit('delete', invoice.id)"
        type="button"
      >
        Löschen
      </Button>
      <div class="flex-1" />
      <Button variant="ghost" @click="emit('close')" type="button">Schliessen</Button>
      <Button v-if="!isReadOnly" variant="primary" @click="save" :disabled="!isValid">
        Speichern
      </Button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus, Trash2, X } from 'lucide-vue-next'
import Button from '../ui/button/Button.vue'
import Input from '../ui/input/Input.vue'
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
  due_date: '',
  notes: '',
  project_id: '',
  currency: 'CHF'
})

const itemRows = ref<InvoiceFormItem[]>([])

const isReadOnly = computed(() => props.invoice?.status === 'paid')

watch(
  () => props.invoice,
  (invoice) => {
    if (!invoice) {
      form.value = {
        customer_id: props.customers[0]?.id ?? 0,
        date: new Date().toISOString().split('T')[0],
        due_date: '',
        notes: '',
        project_id: '',
        currency: 'CHF'
      }
      return
    }

    form.value = {
      customer_id: invoice.customer_id,
      date: invoice.date,
      due_date: invoice.due_date || '',
      notes: invoice.notes || '',
      project_id: invoice.project_id || '',
      currency: invoice.currency || 'CHF'
    }
  },
  { immediate: true }
)

watch(
  () => props.items,
  (items) => {
    if (!items.length) {
      itemRows.value = [
        {
          description: '',
          quantity: 1,
          unit: '',
          unit_price: 0
        }
      ]
      return
    }

    itemRows.value = items.map((item) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      unit: item.unit || '',
      unit_price: item.unit_price
    }))
  },
  { immediate: true }
)

const isValid = computed(() => {
  if (!form.value.customer_id || !form.value.date) {
    return false
  }

  return itemRows.value.every((item) => {
    if (!item.description.trim()) return false
    if (Number(item.quantity) <= 0) return false
    if (Number(item.unit_price) < 0) return false
    return true
  })
})

const liveTotal = computed(() => {
  return itemRows.value.reduce((sum, item) => {
    return sum + Number(item.quantity || 0) * Number(item.unit_price || 0)
  }, 0)
})

const addItem = () => {
  itemRows.value.push({
    description: '',
    quantity: 1,
    unit: '',
    unit_price: 0
  })
}

const removeItem = (index: number) => {
  if (itemRows.value.length === 1) {
    itemRows.value[0] = {
      description: '',
      quantity: 1,
      unit: '',
      unit_price: 0
    }
    return
  }

  itemRows.value.splice(index, 1)
}

const save = () => {
  if (!isValid.value || isReadOnly.value) {
    return
  }

  emit('save', {
    invoice: {
      id: props.invoice?.id,
      customer_id: Number(form.value.customer_id),
      date: form.value.date,
      due_date: form.value.due_date || null,
      notes: form.value.notes || null,
      project_id: form.value.project_id || null,
      currency: form.value.currency || 'CHF'
    },
    items: itemRows.value.map((item) => ({
      id: item.id,
      description: item.description.trim(),
      quantity: Number(item.quantity),
      unit: item.unit.trim(),
      unit_price: Number(item.unit_price)
    }))
  })
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
    <div class="bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[92vh] overflow-hidden" @click.stop>
      <div class="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-900/50">
        <div>
          <h2 class="text-xl font-semibold text-white">
            {{ invoice?.id ? `Rechnung ${invoice.number}` : 'Neue Rechnung' }}
          </h2>
          <p v-if="invoice" class="text-xs text-neutral-500 mt-1">Status: {{ invoice.status }}</p>
        </div>

        <button
          @click="emit('close')"
          class="text-neutral-500 hover:text-white transition-colors focus:outline-none rounded-full p-1 hover:bg-neutral-800"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Kunde</label>
            <select
              v-model="form.customer_id"
              :disabled="isReadOnly"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors disabled:opacity-60"
            >
              <option v-for="customer in customers" :key="customer.id" :value="customer.id">
                {{ customer.name }}
              </option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Projekt (optional)</label>
            <select
              v-model="form.project_id"
              :disabled="isReadOnly"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors disabled:opacity-60"
            >
              <option value="">Kein Projekt</option>
              <option
                v-for="project in projects.filter((p) => !p.is_archived || p.id === form.project_id)"
                :key="project.id"
                :value="project.id"
              >
                {{ project.name }}
              </option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Rechnungsdatum</label>
            <Input v-model="form.date" type="date" :disabled="isReadOnly" />
          </div>

          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Fällig am</label>
            <Input v-model="form.due_date" type="date" :disabled="isReadOnly" />
          </div>
        </div>

        <div class="space-y-1.5">
          <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Notizen</label>
          <textarea
            v-model="form.notes"
            rows="3"
            :disabled="isReadOnly"
            class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors resize-none disabled:opacity-60"
            placeholder="Zusätzliche Hinweise"
          ></textarea>
        </div>

        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold uppercase tracking-wider text-neutral-400">Positionen</h3>
            <Button v-if="!isReadOnly" variant="outline" size="sm" class="gap-2" @click="addItem">
              <Plus class="w-4 h-4" />
              Position hinzufügen
            </Button>
          </div>

          <div class="rounded-lg border border-neutral-800 overflow-hidden">
            <table class="w-full text-sm">
              <thead class="bg-neutral-950/60">
                <tr class="text-neutral-400">
                  <th class="py-2 px-3 text-left font-semibold">Beschreibung</th>
                  <th class="py-2 px-3 text-right font-semibold w-24">Menge</th>
                  <th class="py-2 px-3 text-left font-semibold w-28">Einheit</th>
                  <th class="py-2 px-3 text-right font-semibold w-36">Einzelpreis</th>
                  <th class="py-2 px-3 text-right font-semibold w-36">Total</th>
                  <th class="py-2 px-3 w-12"></th>
                </tr>
              </thead>

              <tbody class="divide-y divide-neutral-800/70">
                <tr v-for="(item, index) in itemRows" :key="item.id || `row-${index}`">
                  <td class="py-2 px-3">
                    <Input v-model="item.description" :disabled="isReadOnly" placeholder="Leistung" />
                  </td>
                  <td class="py-2 px-3">
                    <Input v-model="item.quantity" :disabled="isReadOnly" type="number" min="0.01" step="0.01" class="text-right" />
                  </td>
                  <td class="py-2 px-3">
                    <Input v-model="item.unit" :disabled="isReadOnly" placeholder="h" />
                  </td>
                  <td class="py-2 px-3">
                    <Input v-model="item.unit_price" :disabled="isReadOnly" type="number" min="0" step="0.05" class="text-right" />
                  </td>
                  <td class="py-2 px-3 text-right text-neutral-300">
                    {{ (Number(item.quantity || 0) * Number(item.unit_price || 0)).toFixed(2) }} CHF
                  </td>
                  <td class="py-2 px-3">
                    <button
                      v-if="!isReadOnly"
                      class="text-neutral-500 hover:text-red-500 transition-colors p-1 rounded hover:bg-red-500/10"
                      @click="removeItem(index)"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="text-right text-lg font-semibold">
            Total: <span class="text-green-400">{{ liveTotal.toFixed(2) }} CHF</span>
          </div>
        </div>
      </div>

      <div class="px-6 py-4 border-t border-neutral-800 bg-neutral-950/80 flex justify-between items-center gap-3">
        <Button
          v-if="invoice?.id && !isReadOnly"
          variant="destructive"
          @click="emit('delete', invoice.id)"
          type="button"
          size="sm"
        >
          Löschen
        </Button>
        <div v-else></div>

        <div class="flex items-center gap-3">
          <Button variant="outline" @click="emit('close')" type="button">Schliessen</Button>
          <Button v-if="!isReadOnly" @click="save" :disabled="!isValid">Speichern</Button>
        </div>
      </div>
    </div>
  </div>
</template>

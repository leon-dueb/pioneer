<script setup lang="ts">
import { ref, computed, onMounted, toRaw } from 'vue'
import { Plus, Search, Users } from 'lucide-vue-next'
import Button from '../components/ui/button/Button.vue'
import Input from '../components/ui/input/Input.vue'
import InputField from '../components/ui/InputField.vue'
import Modal from '../components/ui/Modal.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import { useFeedback } from '../composables/useFeedback'
import type { Customer } from '../../../shared/types'

const customers = ref<Customer[]>([])
const invoiceCounts = ref<Record<number, number>>({})
const searchQuery = ref('')
const isDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const customerToDelete = ref<number | null>(null)
const isSaving = ref(false)
const isLoading = ref(false)
const { showError, showSuccess } = useFeedback()

const defaultForm = {
  name: '',
  email: '',
  phone: '',
  street: '',
  street_number: '',
  zip: '',
  city: '',
  country: 'CH',
  notes: '',
  is_active: 1
}

const form = ref({ ...defaultForm })
const editingId = ref<number | null>(null)

const loadCustomers = async () => {
  isLoading.value = true
  try {
    customers.value = await window.api.customers.list()
    invoiceCounts.value = await window.api.customers.getInvoiceCounts()
  } catch (error: unknown) {
    console.error('Error loading customers:', error)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => loadCustomers())

const filteredCustomers = computed(() => {
  const query = searchQuery.value.toLowerCase()
  if (!query) return customers.value
  return customers.value.filter(
    (c) => c.name.toLowerCase().includes(query) || c.email?.toLowerCase().includes(query)
  )
})

const openCreateDialog = () => {
  editingId.value = null
  form.value = { ...defaultForm }
  isDialogOpen.value = true
}

const openEditDialog = (customer: Customer) => {
  editingId.value = customer.id
  form.value = {
    name: customer.name,
    email: customer.email || '',
    phone: customer.phone || '',
    street: customer.street || '',
    street_number: customer.street_number || '',
    zip: customer.zip || '',
    city: customer.city || '',
    country: customer.country || 'CH',
    notes: customer.notes || '',
    is_active: customer.is_active ?? 1
  }
  isDialogOpen.value = true
}

const closeDialog = () => { isDialogOpen.value = false }

const saveCustomer = async () => {
  isSaving.value = true
  try {
    const payload = structuredClone(toRaw(form.value))
    if (editingId.value) {
      await window.api.customers.update(editingId.value, payload)
    } else {
      await window.api.customers.create(payload)
    }
    closeDialog()
    await loadCustomers()
  } catch (error: unknown) {
    console.error('Save error:', error)
    showError('Fehler beim Speichern: ' + (error instanceof Error ? error.message : String(error)))
  } finally {
    isSaving.value = false
  }
}

const confirmDelete = (id: number) => {
  customerToDelete.value = id
  isDeleteDialogOpen.value = true
}

const deleteCustomer = async () => {
  if (!customerToDelete.value) return
  try {
    await window.api.customers.softDelete(customerToDelete.value)
    isDeleteDialogOpen.value = false
    customerToDelete.value = null
    showSuccess('Kunde wurde gelöscht.')
    await loadCustomers()
  } catch (error: unknown) {
    showError('Fehler beim Löschen: ' + (error instanceof Error ? error.message : String(error)))
  }
}
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-5xl mx-auto space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text-primary">Kunden</h1>
        <p class="text-sm text-text-secondary mt-1">Verwalte deine Kunden für die Rechnungsstellung.</p>
      </div>
      <Button @click="openCreateDialog">
        <Plus class="w-4 h-4" aria-hidden="true" />
        Kunde hinzufügen
      </Button>
    </div>

    <!-- Search -->
    <div class="relative max-w-sm">
      <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" aria-hidden="true" />
      <Input
        v-model="searchQuery"
        type="text"
        placeholder="Suchen nach Name oder Email…"
        class="pl-9"
      />
    </div>

    <!-- Table -->
    <div class="flex-1 bg-bg-surface border border-border rounded-lg overflow-hidden">
      <!-- Empty state -->
      <EmptyState
        v-if="!isLoading && customers.length === 0"
        :icon="Users"
        title="Keine Kunden vorhanden"
        description="Füge deinen ersten Kunden hinzu."
      >
        <Button @click="openCreateDialog">
          <Plus class="w-4 h-4" />
          Kunde hinzufügen
        </Button>
      </EmptyState>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm border-collapse">
          <thead class="sticky top-0 bg-bg-surface z-10">
            <tr>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Name / Firma</th>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Email</th>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Telefon</th>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Ort</th>
              <th class="px-4 py-2.5 text-center text-xs font-medium text-text-secondary border-b border-border">Rechnungen</th>
              <th class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Aktionen</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="isLoading">
              <tr v-for="i in 6" :key="`skeleton-${i}`" class="border-b border-border-subtle">
                <td v-for="col in 5" :key="`skeleton-${i}-${col}`" class="px-4 py-3">
                  <div class="h-4 bg-bg-hover rounded animate-pulse" />
                </td>
              </tr>
            </template>
            <tr
              v-else
              v-for="customer in filteredCustomers"
              :key="customer.id"
              class="border-b border-border-subtle hover:bg-bg-hover transition-colors duration-100"
            >
              <td class="px-4 py-3 font-medium text-text-primary">{{ customer.name }}</td>
              <td class="px-4 py-3 text-text-secondary">{{ customer.email || '—' }}</td>
              <td class="px-4 py-3 text-text-secondary">{{ customer.phone || '—' }}</td>
              <td class="px-4 py-3 text-text-secondary">
                {{ customer.city ? `${customer.zip} ${customer.city}` : '—' }}
              </td>
              <td class="px-4 py-3 text-center text-text-secondary text-sm">
                <span v-if="(invoiceCounts[customer.id] ?? 0) > 0" class="font-medium">
                  {{ invoiceCounts[customer.id] }}
                </span>
                <span v-else class="text-text-muted">—</span>
              </td>
              <td class="px-4 py-3 text-right">
                <div class="inline-flex items-center gap-1">
                  <button
                    @click="openEditDialog(customer)"
                    class="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Kunden bearbeiten"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button
                    @click="confirmDelete(customer.id)"
                    class="p-1.5 rounded text-text-muted hover:text-danger hover:bg-danger-bg transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Kunden löschen"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!isLoading && filteredCustomers.length === 0 && customers.length > 0">
              <td colspan="6" class="px-4 py-12 text-center text-text-muted text-sm">
                Keine Kunden für die aktuelle Suche gefunden.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Create / Edit Dialog -->
    <Modal
      :open="isDialogOpen"
      :title="editingId ? 'Kunde bearbeiten' : 'Neuer Kunde'"
      size="lg"
      @close="closeDialog"
    >
      <template #body>
        <div class="space-y-5">
          <p class="text-sm text-text-secondary -mt-1">
            Gib hier die Kundendaten ein. Diese werden für die QR-Rechnungen verwendet.
          </p>

          <InputField label="Name / Firma" required>
            <Input v-model="form.name" placeholder="Pioneer AG" autofocus />
          </InputField>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="E-Mail">
              <Input v-model="form.email" type="email" placeholder="info@example.com" />
            </InputField>
            <InputField label="Telefon">
              <Input v-model="form.phone" placeholder="+41 79 123 45 67" />
            </InputField>
          </div>

          <div class="grid grid-cols-[1fr_100px] gap-4">
            <InputField label="Strasse">
              <Input v-model="form.street" placeholder="Musterstrasse" />
            </InputField>
            <InputField label="Nr.">
              <Input v-model="form.street_number" placeholder="12a" />
            </InputField>
          </div>

          <div class="grid grid-cols-[100px_1fr_80px] gap-4">
            <InputField label="PLZ">
              <Input v-model="form.zip" placeholder="8000" />
            </InputField>
            <InputField label="Ort">
              <Input v-model="form.city" placeholder="Zürich" />
            </InputField>
            <InputField label="Land">
              <Input v-model="form.country" placeholder="CH" />
            </InputField>
          </div>

          <InputField label="Notizen (intern)">
            <Input v-model="form.notes" placeholder="Bemerkungen zum Kunden…" />
          </InputField>
        </div>
      </template>
      <template #footer>
        <Button variant="ghost" @click="closeDialog">Abbrechen</Button>
        <Button @click="saveCustomer" :disabled="!form.name || isSaving" :loading="isSaving">
          Speichern
        </Button>
      </template>
    </Modal>

    <!-- Delete Confirmation Dialog -->
    <Modal
      :open="isDeleteDialogOpen"
      title="Kunde löschen?"
      size="sm"
      @close="isDeleteDialogOpen = false"
    >
      <template #body>
        <p class="text-sm text-text-secondary leading-relaxed">
          Möchtest du diesen Kunden wirklich löschen? Bestehende Rechnungen bleiben erhalten, aber der
          Kunde taucht nicht mehr in der Auswahl für neue Einträge auf.
        </p>
      </template>
      <template #footer>
        <Button variant="ghost" @click="isDeleteDialogOpen = false">Abbrechen</Button>
        <Button variant="danger" @click="deleteCustomer">Löschen</Button>
      </template>
    </Modal>
  </div>
</template>

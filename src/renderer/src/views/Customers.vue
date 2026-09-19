<script setup lang="ts">
import { ref, computed, onMounted, toRaw } from 'vue'
import { PhPlus, PhMagnifyingGlass, PhUsers, PhPencil, PhTrash } from '@phosphor-icons/vue'
import Button from '../components/ui/button/Button.vue'
import IconButton from '../components/ui/IconButton.vue'
import Input from '../components/ui/input/Input.vue'
import InputField from '../components/ui/InputField.vue'
import Modal from '../components/ui/Modal.vue'
import PageShell from '../components/ui/PageShell.vue'
import RecordList from '../components/ui/RecordList.vue'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import type { Customer } from '../../../shared/types'

const customers = ref<Customer[]>([])
const invoiceCounts = ref<Record<number, number>>({})
const searchQuery = ref('')
const isDialogOpen = ref(false)
const isSaving = ref(false)
const isLoading = ref(false)
const loadError = ref<string | null>(null)
const { showError, showSuccess } = useFeedback()
const dialog = useDialog()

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
  loadError.value = null
  try {
    customers.value = await window.api.customers.list()
    invoiceCounts.value = await window.api.customers.getInvoiceCounts()
  } catch (error: unknown) {
    console.error('Error loading customers:', error)
    loadError.value = error instanceof Error ? error.message : String(error)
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

const closeDialog = () => {
  isDialogOpen.value = false
}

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

const resetFilters = () => {
  searchQuery.value = ''
}

const deleteCustomer = async (id: number) => {
  const confirmed = await dialog.confirm({
    title: 'Kunde löschen',
    message:
      'Möchtest du diesen Kunden wirklich löschen? Bestehende Rechnungen bleiben erhalten, aber der Kunde taucht nicht mehr in der Auswahl für neue Einträge auf.',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!confirmed) return

  try {
    await window.api.customers.softDelete(id)
    showSuccess('Kunde wurde gelöscht.')
    await loadCustomers()
  } catch (error: unknown) {
    showError('Fehler beim Löschen: ' + (error instanceof Error ? error.message : String(error)))
  }
}
</script>

<template>
  <PageShell
    title="Kunden"
    subtitle="Kontakte für die Rechnungsstellung — Name, Adresse und Kontaktdaten."
  >
    <template #actions>
      <Button @click="openCreateDialog">
        <PhPlus :size="16" aria-hidden="true" />
        Kunde hinzufügen
      </Button>
    </template>

    <div class="flex h-full min-h-0 flex-col space-y-4">
      <!-- Search -->
      <div class="relative max-w-sm shrink-0">
        <PhMagnifyingGlass
          :size="16"
          class="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
          aria-hidden="true"
        />
        <Input
          v-model="searchQuery"
          type="text"
          placeholder="Suchen nach Name oder Email…"
          class="pl-9"
        />
      </div>

      <!-- Table -->
      <div
        class="flex-1 min-h-0 bg-bg-surface border border-border-subtle ui-card rounded-lg overflow-hidden"
      >
        <RecordList
          :loading="isLoading"
          :error="loadError"
          :empty="!isLoading && !loadError && customers.length === 0"
          :filtered-empty="
            !isLoading && !loadError && customers.length > 0 && filteredCustomers.length === 0
          "
          @retry="loadCustomers"
          @clear-filters="resetFilters"
        >
          <template #empty>
            <div class="flex flex-col items-center gap-3 text-center">
              <PhUsers :size="28" class="text-text-muted" aria-hidden="true" />
              <p class="text-sm font-medium text-text-primary">Keine Kunden vorhanden</p>
              <p class="text-xs text-text-muted">Füge deinen ersten Kunden hinzu.</p>
              <Button @click="openCreateDialog">
                <PhPlus :size="16" />
                Kunde hinzufügen
              </Button>
            </div>
          </template>

          <div class="overflow-x-auto">
            <table class="w-full text-sm border-collapse">
              <thead class="sticky top-0 bg-bg-surface z-10">
                <tr>
                  <th
                    class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border-subtle"
                  >
                    Name / Firma
                  </th>
                  <th
                    class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border-subtle"
                  >
                    Email
                  </th>
                  <th
                    class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border-subtle"
                  >
                    Telefon
                  </th>
                  <th
                    class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border-subtle"
                  >
                    Ort
                  </th>
                  <th
                    class="px-4 py-2.5 text-center text-xs font-medium text-text-secondary border-b border-border-subtle"
                  >
                    Rechnungen
                  </th>
                  <th
                    class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border-subtle"
                  >
                    Aktionen
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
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
                      <IconButton
                        :icon="PhPencil"
                        label="Kunden bearbeiten"
                        @click="openEditDialog(customer)"
                      />
                      <IconButton
                        :icon="PhTrash"
                        label="Kunden löschen"
                        variant="danger"
                        @click="deleteCustomer(customer.id)"
                      />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </RecordList>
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
  </PageShell>
</template>

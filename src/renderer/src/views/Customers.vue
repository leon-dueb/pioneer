<script setup lang="ts">
import { ref, computed, onMounted, toRaw } from 'vue'
import { Plus, Search, Pencil, Trash2 } from 'lucide-vue-next'
import Button from '../components/ui/button/Button.vue'
import Input from '../components/ui/input/Input.vue'
import type { Customer } from '../../../shared/types'

const customers = ref<Customer[]>([])
const searchQuery = ref('')

const isDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const customerToDelete = ref<number | null>(null)
const isSaving = ref(false)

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
  try {
    customers.value = await window.api.customers.list()
  } catch (error: any) {
    console.error("Error loading customers:", error)
  }
}

onMounted(() => {
  loadCustomers()
})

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
  } catch (error: any) {
    console.error("Save error:", error)
    alert('Fehler beim Speichern: ' + error.message)
  } finally {
    isSaving.value = false
  }
}

const confirmDelete = (id: number) => {
  customerToDelete.value = id
  isDeleteDialogOpen.value = true
}

const deleteCustomer = async () => {
  if (customerToDelete.value) {
    try {
      await window.api.customers.softDelete(customerToDelete.value)
      isDeleteDialogOpen.value = false
      customerToDelete.value = null
      await loadCustomers()
    } catch (error: any) {
      alert("Fehler beim Löschen: " + error.message)
    }
  }
}
</script>

<template>
  <div class="p-8 max-w-5xl mx-auto space-y-8 pb-20">
    <div class="flex justify-between items-start">
      <div>
        <h1 class="text-3xl font-bold mb-2">Kunden</h1>
        <p class="text-neutral-400">Verwalte deine Kunden für die Rechnungsstellung.</p>
      </div>
      <Button @click="openCreateDialog" class="gap-2">
        <Plus class="w-4 h-4" />
        Kunde hinzufügen
      </Button>
    </div>

    <!-- Search / Filter -->
    <div class="flex items-center gap-2 max-w-sm">
      <div class="relative w-full items-center">
        <Input
          v-model="searchQuery"
          type="text"
          placeholder="Suchen nach Name oder Email..."
          class="pl-10 bg-neutral-950 border-neutral-800"
        />
        <span class="absolute start-0 inset-y-0 flex items-center justify-center px-3">
          <Search class="size-4 text-neutral-500" />
        </span>
      </div>
    </div>

    <!-- Table -->
    <div class="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden shadow-sm">
      <table class="w-full text-sm text-left">
        <thead class="bg-neutral-900 border-b border-neutral-800 text-xs text-neutral-400 uppercase font-semibold">
          <tr>
            <th class="py-4 px-5 align-middle tracking-wider">Name / Firma</th>
            <th class="py-4 px-5 align-middle tracking-wider">Email</th>
            <th class="py-4 px-5 align-middle tracking-wider">Telefon</th>
            <th class="py-4 px-5 align-middle tracking-wider">Ort</th>
            <th class="py-4 px-5 align-middle tracking-wider text-right">Aktionen</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-neutral-800/50">
          <tr
            v-for="customer in filteredCustomers"
            :key="customer.id"
            class="transition-colors hover:bg-neutral-900/50"
          >
            <td class="py-4 px-5 align-middle font-medium text-white">{{ customer.name }}</td>
            <td class="py-4 px-5 align-middle text-neutral-300">{{ customer.email || '-' }}</td>
            <td class="py-4 px-5 align-middle text-neutral-300">{{ customer.phone || '-' }}</td>
            <td class="py-4 px-5 align-middle text-neutral-300">{{ customer.city ? (customer.zip + ' ' + customer.city) : '-' }}</td>
            <td class="py-4 px-5 align-middle text-right space-x-2">
              <button @click="openEditDialog(customer)" class="text-neutral-500 hover:text-white transition-colors focus:outline-none p-1.5 rounded-md hover:bg-neutral-800 inline-flex">
                <Pencil class="w-4 h-4" />
              </button>
              <button @click="confirmDelete(customer.id)" class="text-neutral-500 hover:text-red-500 transition-colors focus:outline-none p-1.5 rounded-md hover:bg-red-500/10 inline-flex">
                <Trash2 class="w-4 h-4" />
              </button>
            </td>
          </tr>
          <tr v-if="filteredCustomers.length === 0">
            <td colspan="5" class="py-12 text-center text-neutral-500">
              <div class="flex flex-col items-center justify-center gap-3">
                <Search class="w-8 h-8 opacity-20" />
                <p>Keine Kunden gefunden.</p>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Create / Edit Dialog -->
    <div
      v-if="isDialogOpen"
      class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
    >
      <div 
        class="bg-neutral-950 w-full max-w-2xl rounded-xl shadow-2xl border border-neutral-800 flex flex-col max-h-[90vh]"
      >
        <div class="flex flex-col p-6 pb-4 border-b border-neutral-800 shrink-0">
          <h2 class="text-xl font-semibold leading-none text-white tracking-tight">
            {{ editingId ? 'Kunde bearbeiten' : 'Neuer Kunde' }}
          </h2>
          <p class="text-sm text-neutral-400 mt-2">
            Gib hier die Kundendaten ein. Diese werden für die QR-Rechnungen verwendet.
          </p>
        </div>

        <div class="overflow-y-auto p-6 space-y-6 flex-1 custom-scrollbar">
          
          <div class="space-y-2">
            <label for="name" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Name / Firma *</label>
            <Input id="name" v-model="form.name" placeholder="Pioneer AG" autofocus />
          </div>
          
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-6">
            <div class="space-y-2">
              <label for="email" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">E-Mail</label>
              <Input id="email" type="email" v-model="form.email" placeholder="info@example.com" />
            </div>
            <div class="space-y-2">
              <label for="phone" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Telefon</label>
              <Input id="phone" v-model="form.phone" placeholder="+41 79 123 45 67" />
            </div>
          </div>

          <div class="grid grid-cols-[1fr_100px] gap-y-6 gap-x-6">
            <div class="space-y-2">
              <label for="street" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Strasse</label>
              <Input id="street" v-model="form.street" placeholder="Musterstrasse" />
            </div>
            <div class="space-y-2">
              <label for="street_number" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Nummer</label>
              <Input id="street_number" v-model="form.street_number" placeholder="12a" />
            </div>
          </div>

          <div class="grid grid-cols-[100px_1fr_100px] gap-y-6 gap-x-6">
            <div class="space-y-2">
              <label for="zip" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">PLZ</label>
              <Input id="zip" v-model="form.zip" placeholder="8000" />
            </div>
            <div class="space-y-2">
              <label for="city" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Ort</label>
              <Input id="city" v-model="form.city" placeholder="Zürich" />
            </div>
            <div class="space-y-2">
              <label for="country" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Land</label>
              <Input id="country" v-model="form.country" placeholder="CH" />
            </div>
          </div>

          <div class="space-y-2">
            <label for="notes" class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Notizen (Intern)</label>
            <Input id="notes" v-model="form.notes" placeholder="Bemerkungen zum Kunden..." />
          </div>

        </div>

        <div class="flex justify-end gap-3 p-6 pt-4 border-t border-neutral-800 shrink-0 bg-neutral-950/50 rounded-b-xl">
          <Button variant="outline" @click="closeDialog" type="button">Abbrechen</Button>
          <Button @click="saveCustomer" :disabled="!form.name || isSaving">
            {{ isSaving ? 'Speichert...' : 'Speichern' }}
          </Button>
        </div>
      </div>
    </div>

    <!-- Delete Confirmation Dialog -->
    <div
      v-if="isDeleteDialogOpen"
      class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 animate-in fade-in duration-200"
    >
      <div class="bg-neutral-950 w-full max-w-sm rounded-xl shadow-2xl border border-neutral-800 p-6 flex flex-col gap-6">
        <div>
          <h2 class="text-lg font-semibold text-white">Kunde löschen?</h2>
          <p class="text-sm text-neutral-400 mt-2 leading-relaxed">
            Möchtest du diesen Kunden wirklich löschen? Bestehende Rechnungen bleiben erhalten, aber der Kunde taucht nicht mehr in der Auswahl für neue Einträge auf.
          </p>
        </div>
        <div class="flex justify-end gap-3">
          <Button variant="outline" @click="isDeleteDialogOpen = false">Abbrechen</Button>
          <Button variant="destructive" @click="deleteCustomer">Löschen</Button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #333;
  border-radius: 10px;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: #555;
}
</style>

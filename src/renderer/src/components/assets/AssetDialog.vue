<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { X } from 'lucide-vue-next'
import type { Asset } from '../../../../shared/types'

interface Props {
  open: boolean
  asset: Asset | null
}

interface Emits {
  (e: 'close'): void
  (e: 'save', asset: Asset): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const name = ref('')
const purchasePrice = ref<string>('')
const purchaseDate = ref('')
const usefulLifeYears = ref<string>('')
const businessUsePercent = ref<string>('100')
const description = ref('')

const errors = ref<Record<string, string>>({})

const isValid = computed(() => {
  return (
    name.value.trim().length > 0 &&
    purchasePrice.value &&
    Number(purchasePrice.value) > 0 &&
    purchaseDate.value &&
    usefulLifeYears.value &&
    Number(usefulLifeYears.value) > 0 &&
    Number(businessUsePercent.value) >= 1 &&
    Number(businessUsePercent.value) <= 100
  )
})

const resetForm = () => {
  name.value = ''
  purchasePrice.value = ''
  purchaseDate.value = ''
  usefulLifeYears.value = ''
  businessUsePercent.value = '100'
  description.value = ''
  errors.value = {}
}

watch(
  () => props.open,
  (open) => {
    if (!open) return

    const asset = props.asset
    if (asset) {
      // Edit mode
      name.value = asset.name
      purchasePrice.value = asset.purchase_price.toString()
      purchaseDate.value = asset.purchase_date
      usefulLifeYears.value = asset.useful_life_years.toString()
      businessUsePercent.value = asset.business_use_percent.toString()
      description.value = asset.description || ''
      errors.value = {}
      return
    }

    // Create mode
    resetForm()
  },
  { immediate: true }
)

const handleClose = () => {
  resetForm()
  emit('close')
}

const handleSave = async () => {
  errors.value = {}

  // Validate
  if (name.value.trim().length === 0) {
    errors.value.name = 'Name erforderlich'
  }

  const price = Number(purchasePrice.value)
  if (!purchasePrice.value || isNaN(price) || price <= 0) {
    errors.value.purchase_price = 'Anschaffungswert erforderlich (> 0)'
  }

  if (!purchaseDate.value) {
    errors.value.purchase_date = 'Kaufdatum erforderlich'
  }

  const lifeyears = Number(usefulLifeYears.value)
  if (!usefulLifeYears.value || isNaN(lifeyears) || lifeyears < 1) {
    errors.value.useful_life_years = 'Nutzungsdauer erforderlich (≥ 1 Jahr)'
  }

  const bup = Number(businessUsePercent.value)
  if (isNaN(bup) || bup < 1 || bup > 100) {
    errors.value.business_use_percent = 'BUP muss zwischen 1 und 100 liegen'
  }

  if (Object.keys(errors.value).length > 0) {
    return
  }

  try {
    let saved: Asset

    if (props.asset) {
      // Update existing
      saved = await window.api.assets.update(props.asset.id, {
        name: name.value.trim(),
        purchase_price: price,
        purchase_date: purchaseDate.value,
        useful_life_years: lifeyears,
        business_use_percent: bup,
        description: description.value || null
      })
    } else {
      // Create new
      saved = await window.api.assets.create({
        name: name.value.trim(),
        purchase_price: price,
        purchase_date: purchaseDate.value,
        useful_life_years: lifeyears,
        business_use_percent: bup,
        description: description.value || null
      })
    }

    emit('save', saved)
    resetForm()
  } catch (error) {
    errors.value._submit = (error as Error).message || 'Fehler beim Speichern'
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-neutral-900 border border-neutral-800 rounded-xl max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between p-6 border-b border-neutral-800">
          <h2 class="text-xl font-bold text-white">
            {{ asset ? 'Anlage bearbeiten' : 'Neue Anlage erstellen' }}
          </h2>
          <button
            @click="handleClose"
            class="text-neutral-400 hover:text-white transition-colors"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="p-6 space-y-4">
          <!-- Submit Error -->
          <div v-if="errors._submit" class="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm">
            {{ errors._submit }}
          </div>

          <!-- Name -->
          <div>
            <label class="block text-sm font-medium text-neutral-300 mb-2">
              Name *
              <span v-if="errors.name" class="text-red-400 text-xs">— {{ errors.name }}</span>
            </label>
            <input
              v-model="name"
              type="text"
              placeholder="z.B. Laptop, Schreibtisch, Kfz"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
              :class="{ 'border-red-500': errors.name }"
            />
          </div>

          <!-- Purchase Price -->
          <div>
            <label class="block text-sm font-medium text-neutral-300 mb-2">
              Anschaffungswert (CHF) *
              <span v-if="errors.purchase_price" class="text-red-400 text-xs">— {{ errors.purchase_price }}</span>
            </label>
            <input
              v-model="purchasePrice"
              type="number"
              placeholder="0.00"
              step="0.01"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
              :class="{ 'border-red-500': errors.purchase_price }"
            />
          </div>

          <!-- Purchase Date -->
          <div>
            <label class="block text-sm font-medium text-neutral-300 mb-2">
              Kaufdatum *
              <span v-if="errors.purchase_date" class="text-red-400 text-xs">— {{ errors.purchase_date }}</span>
            </label>
            <input
              v-model="purchaseDate"
              type="date"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
              :class="{ 'border-red-500': errors.purchase_date }"
            />
          </div>

          <!-- Useful Life -->
          <div>
            <label class="block text-sm font-medium text-neutral-300 mb-2">
              Nutzungsdauer (Jahre) *
              <span v-if="errors.useful_life_years" class="text-red-400 text-xs">— {{ errors.useful_life_years }}</span>
            </label>
            <input
              v-model="usefulLifeYears"
              type="number"
              placeholder="5"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
              :class="{ 'border-red-500': errors.useful_life_years }"
            />
          </div>

          <!-- Business Use Percent -->
          <div>
            <label class="block text-sm font-medium text-neutral-300 mb-2">
              Betriebsanteil (%) *
              <span v-if="errors.business_use_percent" class="text-red-400 text-xs">— {{ errors.business_use_percent }}</span>
            </label>
            <input
              v-model="businessUsePercent"
              type="number"
              placeholder="100"
              min="1"
              max="100"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
              :class="{ 'border-red-500': errors.business_use_percent }"
            />
          </div>

          <!-- Description -->
          <div>
            <label class="block text-sm font-medium text-neutral-300 mb-2">Beschreibung</label>
            <textarea
              v-model="description"
              placeholder="Optionale Notizen..."
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors resize-none"
              rows="3"
            />
          </div>
        </div>

        <!-- Footer -->
        <div class="flex gap-3 p-6 border-t border-neutral-800 bg-neutral-950">
          <button
            @click="handleClose"
            class="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
          >
            Abbrechen
          </button>
          <button
            @click="handleSave"
            :disabled="!isValid"
            class="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-neutral-700 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium transition-colors"
          >
            {{ asset ? 'Speichern' : 'Erstellen' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

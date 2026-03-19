<script setup lang="ts">
import { ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import type { Asset } from '../../../../shared/types'

interface Props {
  open: boolean
  asset: Asset | null
}

interface Emits {
  (e: 'close'): void
  (e: 'sell'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const dateSold = ref('')
const salePrice = ref<string>('')
const errors = ref<Record<string, string>>({})
const loading = ref(false)

const resetForm = () => {
  dateSold.value = new Date().toISOString().split('T')[0]
  salePrice.value = ''
  errors.value = {}
}

watch(
  () => props.open,
  (open) => {
    if (open && props.asset) {
      resetForm()
    }
  },
  { immediate: true }
)

const handleClose = () => {
  resetForm()
  emit('close')
}

const handleSell = async () => {
  errors.value = {}

  if (!dateSold.value) {
    errors.value.date_sold = 'Verkaufsdatum erforderlich'
  }

  const price = Number(salePrice.value)
  if (!salePrice.value || isNaN(price) || price < 0) {
    errors.value.sale_price = 'Verkaufspreis erforderlich (≥ 0)'
  }

  if (Object.keys(errors.value).length > 0) {
    return
  }

  try {
    if (!props.asset) {
      throw new Error('Keine Anlage ausgewählt')
    }

    loading.value = true
    await window.api.assets.sell(props.asset.id, dateSold.value, price)

    emit('sell')
    resetForm()
  } catch (error) {
    errors.value._submit = (error as Error).message || 'Fehler beim Verkaufen'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open && asset" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-neutral-900 border border-neutral-800 rounded-xl max-w-md w-full mx-4">
        <div class="flex items-center justify-between p-6 border-b border-neutral-800">
          <h2 class="text-xl font-bold text-white">
            {{ asset.name }} verkaufen
          </h2>
          <button
            @click="handleClose"
            :disabled="loading"
            class="text-neutral-400 hover:text-white transition-colors disabled:opacity-50"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="p-6 space-y-4">
          <!-- Submit Error -->
          <div v-if="errors._submit" class="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm">
            {{ errors._submit }}
          </div>

          <!-- Date Sold -->
          <div>
            <label class="block text-sm font-medium text-neutral-300 mb-2">
              Verkaufsdatum *
              <span v-if="errors.date_sold" class="text-red-400 text-xs">— {{ errors.date_sold }}</span>
            </label>
            <input
              v-model="dateSold"
              type="date"
              :disabled="loading"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors disabled:opacity-50"
              :class="{ 'border-red-500': errors.date_sold }"
            />
          </div>

          <!-- Sale Price -->
          <div>
            <label class="block text-sm font-medium text-neutral-300 mb-2">
              Verkaufspreis (CHF) *
              <span v-if="errors.sale_price" class="text-red-400 text-xs">— {{ errors.sale_price }}</span>
            </label>
            <input
              v-model="salePrice"
              type="number"
              placeholder="0.00"
              step="0.01"
              :disabled="loading"
              class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors disabled:opacity-50"
              :class="{ 'border-red-500': errors.sale_price }"
            />
          </div>

          <!-- Info -->
          <div class="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 text-blue-300 text-sm">
            Eine Einnahmetransaction wird automatisch erstellt.
          </div>
        </div>

        <!-- Footer -->
        <div class="flex gap-3 p-6 border-t border-neutral-800 bg-neutral-950">
          <button
            @click="handleClose"
            :disabled="loading"
            class="flex-1 bg-neutral-800 hover:bg-neutral-700 disabled:bg-neutral-700 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium transition-colors"
          >
            Abbrechen
          </button>
          <button
            @click="handleSell"
            :disabled="loading || !dateSold || !salePrice"
            class="flex-1 bg-green-600 hover:bg-green-700 disabled:bg-neutral-700 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
          >
            <span v-if="loading" class="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></span>
            {{ loading ? 'Wird verarbeitet...' : 'Verkaufen' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Asset } from '../../../../shared/types'
import Modal from '../ui/Modal.vue'
import Button from '../ui/Button.vue'
import InputField from '../ui/InputField.vue'
import Input from '../ui/input/Input.vue'
import DatePicker from '../ui/DatePicker.vue'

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
    if (open && props.asset) resetForm()
  },
  { immediate: true }
)

const handleClose = () => {
  resetForm()
  emit('close')
}

const handleSell = async () => {
  errors.value = {}

  if (!dateSold.value) errors.value.date_sold = 'Verkaufsdatum erforderlich'

  const price = Number(salePrice.value)
  if (
    salePrice.value === null ||
    salePrice.value === undefined ||
    salePrice.value === '' ||
    isNaN(price) ||
    price < 0
  )
    errors.value.sale_price = 'Verkaufspreis erforderlich (≥ 0)'

  if (Object.keys(errors.value).length > 0) return

  if (!props.asset) throw new Error('Keine Anlage ausgewählt')

  loading.value = true
  try {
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
  <Modal
    :open="open && !!asset"
    :title="asset ? `${asset.name} verkaufen` : 'Anlage verkaufen'"
    size="sm"
    @close="handleClose"
  >
    <template #body>
      <div class="space-y-4">
        <div
          v-if="errors._submit"
          class="rounded-md border border-negative/30 bg-negative-wash px-3 py-2.5 text-small text-negative"
        >
          {{ errors._submit }}
        </div>

        <InputField label="Verkaufsdatum" required :error="errors.date_sold">
          <DatePicker
            v-model="dateSold"
            :disabled="loading"
            :error="!!errors.date_sold"
            data-autofocus
          />
        </InputField>

        <InputField label="Verkaufspreis (CHF)" required :error="errors.sale_price">
          <Input
            v-model="salePrice"
            type="number"
            placeholder="0.00"
            step="0.01"
            :disabled="loading"
            :error="!!errors.sale_price"
            class="font-mono"
          />
        </InputField>

        <div class="rounded-md border border-line/30 bg-hover px-3 py-2.5 text-small text-ink-2">
          Eine Einnahme-Transaktion wird automatisch erstellt.
        </div>
      </div>
    </template>
    <template #footer>
      <Button variant="ghost" @click="handleClose" :disabled="loading">Abbrechen</Button>
      <Button
        variant="signal"
        @click="handleSell"
        :disabled="loading || !dateSold || !salePrice"
        :loading="loading"
      >
        Verkaufen
      </Button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import type { Asset } from '../../../../shared/types'
import Modal from '../ui/Modal.vue'
import Button from '../ui/button/Button.vue'
import InputField from '../ui/InputField.vue'
import Input from '../ui/input/Input.vue'
import Textarea from '../ui/Textarea.vue'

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
const saving = ref(false)

const isValid = computed(
  () =>
    name.value.trim().length > 0 &&
    purchasePrice.value &&
    Number(purchasePrice.value) > 0 &&
    purchaseDate.value &&
    usefulLifeYears.value &&
    Number(usefulLifeYears.value) > 0 &&
    Number(businessUsePercent.value) >= 1 &&
    Number(businessUsePercent.value) <= 100
)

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
      name.value = asset.name
      purchasePrice.value = asset.purchase_price.toString()
      purchaseDate.value = asset.purchase_date
      usefulLifeYears.value = asset.useful_life_years.toString()
      businessUsePercent.value = asset.business_use_percent.toString()
      description.value = asset.description || ''
      errors.value = {}
    } else {
      resetForm()
    }
  },
  { immediate: true }
)

const handleClose = () => {
  resetForm()
  emit('close')
}

const handleSave = async () => {
  errors.value = {}

  if (name.value.trim().length === 0) errors.value.name = 'Name erforderlich'

  const price = Number(purchasePrice.value)
  if (!purchasePrice.value || isNaN(price) || price <= 0)
    errors.value.purchase_price = 'Anschaffungswert erforderlich (> 0)'

  if (!purchaseDate.value) errors.value.purchase_date = 'Kaufdatum erforderlich'

  const lifeyears = Number(usefulLifeYears.value)
  if (!usefulLifeYears.value || isNaN(lifeyears) || lifeyears < 1)
    errors.value.useful_life_years = 'Nutzungsdauer erforderlich (≥ 1 Jahr)'

  const bup = Number(businessUsePercent.value)
  if (isNaN(bup) || bup < 1 || bup > 100)
    errors.value.business_use_percent = 'BUP muss zwischen 1 und 100 liegen'

  if (Object.keys(errors.value).length > 0) return

  saving.value = true
  try {
    let saved: Asset
    if (props.asset) {
      saved = await window.api.assets.update(props.asset.id, {
        name: name.value.trim(),
        purchase_price: price,
        purchase_date: purchaseDate.value,
        useful_life_years: lifeyears,
        business_use_percent: bup,
        description: description.value || null
      })
    } else {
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
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Modal
    :open="open"
    :title="asset ? 'Anlage bearbeiten' : 'Neue Anlage erstellen'"
    size="md"
    @close="handleClose"
  >
    <template #body>
      <div class="space-y-4">
        <div
          v-if="errors._submit"
          class="rounded-md border border-danger/30 bg-danger-bg px-3 py-2.5 text-sm text-danger"
        >
          {{ errors._submit }}
        </div>

        <InputField label="Name" required :error="errors.name">
          <Input v-model="name" placeholder="z.B. Laptop, Schreibtisch, Kfz" :error="!!errors.name" data-autofocus />
        </InputField>

        <InputField label="Anschaffungswert (CHF)" required :error="errors.purchase_price">
          <Input
            v-model="purchasePrice"
            type="number"
            placeholder="0.00"
            step="0.01"
            :error="!!errors.purchase_price"
            class="font-mono"
          />
        </InputField>

        <InputField label="Kaufdatum" required :error="errors.purchase_date">
          <Input
            v-model="purchaseDate"
            type="date"
            :error="!!errors.purchase_date"
          />
        </InputField>

        <InputField label="Nutzungsdauer (Jahre)" required :error="errors.useful_life_years">
          <Input
            v-model="usefulLifeYears"
            type="number"
            placeholder="5"
            :error="!!errors.useful_life_years"
          />
        </InputField>

        <InputField label="Betriebsanteil (%)" required :error="errors.business_use_percent">
          <Input
            v-model="businessUsePercent"
            type="number"
            placeholder="100"
            min="1"
            max="100"
            :error="!!errors.business_use_percent"
          />
        </InputField>

        <InputField label="Beschreibung">
          <Textarea v-model="description" placeholder="Optionale Notizen…" />
        </InputField>
      </div>
    </template>
    <template #footer>
      <Button variant="ghost" @click="handleClose">Abbrechen</Button>
      <Button @click="handleSave" :disabled="!isValid" :loading="saving">
        {{ asset ? 'Speichern' : 'Erstellen' }}
      </Button>
    </template>
  </Modal>
</template>

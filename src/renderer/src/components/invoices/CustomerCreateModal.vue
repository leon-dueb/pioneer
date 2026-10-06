<script setup lang="ts">
import { ref, reactive } from 'vue'
import Modal from '../ui/Modal.vue'
import InputField from '../ui/InputField.vue'
import Input from '../ui/input/Input.vue'
import Button from '../ui/button/Button.vue'
import { useFeedback } from '../../composables/useFeedback'
import type { Customer } from '../../../../shared/types'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'created', customer: Customer): void
}>()

const { showError } = useFeedback()
const saving = ref(false)

const form = reactive({
  name: '',
  email: '',
  phone: '',
  street: '',
  street_number: '',
  zip: '',
  city: '',
  country: 'CH'
})

const resetForm = () => {
  form.name = ''
  form.email = ''
  form.phone = ''
  form.street = ''
  form.street_number = ''
  form.zip = ''
  form.city = ''
  form.country = 'CH'
}

const close = () => {
  resetForm()
  emit('close')
}

const save = async () => {
  if (!form.name.trim()) return
  saving.value = true
  try {
    const created = await window.api.customers.create({ ...form, notes: null, is_active: 1 })
    emit('created', created)
    resetForm()
  } catch (error) {
    showError(
      'Kunde konnte nicht erstellt werden: ' +
        (error instanceof Error ? error.message : String(error))
    )
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Modal :open="open" title="Neuer Kunde" size="lg" @close="close">
    <template #body>
      <div class="space-y-4">
        <InputField label="Name / Firma" required>
          <Input v-model="form.name" placeholder="Muster AG" autofocus />
        </InputField>

        <div class="grid grid-cols-2 gap-4">
          <InputField label="E-Mail">
            <Input v-model="form.email" type="email" placeholder="info@example.com" />
          </InputField>
          <InputField label="Telefon">
            <Input v-model="form.phone" placeholder="+41 79 123 45 67" />
          </InputField>
        </div>

        <div class="grid grid-cols-[1fr_80px] gap-4">
          <InputField label="Strasse">
            <Input v-model="form.street" placeholder="Musterstrasse" />
          </InputField>
          <InputField label="Nr.">
            <Input v-model="form.street_number" placeholder="12a" />
          </InputField>
        </div>

        <div class="grid grid-cols-[90px_1fr_60px] gap-4">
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
      </div>
    </template>
    <template #footer>
      <Button variant="ghost" @click="close">Abbrechen</Button>
      <Button
        variant="primary"
        :disabled="!form.name.trim() || saving"
        :loading="saving"
        @click="save"
      >
        Kunde erstellen
      </Button>
    </template>
  </Modal>
</template>

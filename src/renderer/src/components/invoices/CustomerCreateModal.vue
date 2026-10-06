<script setup lang="ts">
// A new customer from inside a document editor, in a sheet so the document stays in view.
import { ref, reactive } from 'vue'
import Sheet from '../ui/Sheet.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Button from '../ui/Button.vue'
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
  <Sheet
    :open="open"
    title="Neuer Kunde"
    description="Nur der Name ist Pflicht; die Adresse erscheint auf der Rechnung."
    @close="close"
  >
    <form id="customer-create-form" class="flex flex-col gap-4" @submit.prevent="save">
      <Field label="Name / Firma" required>
        <Input v-model="form.name" placeholder="Muster AG" data-autofocus />
      </Field>

      <div class="grid grid-cols-2 gap-4">
        <Field label="E-Mail">
          <Input v-model="form.email" type="email" placeholder="info@example.com" />
        </Field>
        <Field label="Telefon">
          <Input v-model="form.phone" placeholder="+41 79 123 45 67" />
        </Field>
      </div>

      <div class="grid grid-cols-4 gap-4">
        <Field label="Strasse" class="col-span-3">
          <Input v-model="form.street" placeholder="Musterstrasse" />
        </Field>
        <Field label="Nr.">
          <Input v-model="form.street_number" placeholder="12a" />
        </Field>
      </div>

      <div class="grid grid-cols-4 gap-4">
        <Field label="PLZ">
          <Input v-model="form.zip" placeholder="8000" />
        </Field>
        <Field label="Ort" class="col-span-2">
          <Input v-model="form.city" placeholder="Zürich" />
        </Field>
        <Field label="Land">
          <Input v-model="form.country" placeholder="CH" />
        </Field>
      </div>
    </form>
    <template #footer>
      <Button variant="ghost" @click="close">Abbrechen</Button>
      <Button
        variant="signal"
        type="submit"
        form="customer-create-form"
        :disabled="!form.name.trim()"
        :loading="saving"
      >
        Kunde erstellen
      </Button>
    </template>
  </Sheet>
</template>

<script setup lang="ts">
import { computed, ref, toRaw, watch } from 'vue'
import { useFeedback } from '../../composables/useFeedback'
import Button from '../ui/Button.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import type { Settings } from '../../../../shared/types'
import { errorMessage } from '../../lib/error-message'

type Company = Settings['company']

const props = defineProps<{ company: Company }>()
const emit = defineEmits<{ (e: 'saved'): void }>()

const { showSuccess, showError } = useFeedback()

const draft = ref<Company>(structuredClone(toRaw(props.company)))
const saved = ref(JSON.stringify(draft.value))
const saving = ref(false)

watch(
  () => props.company,
  (company) => {
    draft.value = structuredClone(toRaw(company))
    saved.value = JSON.stringify(draft.value)
  }
)

const dirty = computed(() => JSON.stringify(draft.value) !== saved.value)

async function save(): Promise<boolean> {
  if (!dirty.value || saving.value) return true
  saving.value = true
  try {
    await window.api.settings.setCompany(structuredClone(toRaw(draft.value)))
    saved.value = JSON.stringify(draft.value)
    showSuccess('Firmendaten gespeichert.')
    emit('saved')
    return true
  } catch (error) {
    showError(`Speichern fehlgeschlagen: ${errorMessage(error)}`)
    return false
  } finally {
    saving.value = false
  }
}

defineExpose({ dirty, save })
</script>

<template>
  <form class="space-y-6" @submit.prevent="save">
    <div class="grid grid-cols-2 gap-4">
      <Field label="Firmenname" class="col-span-2">
        <Input v-model="draft.name" placeholder="Pioneer AG" />
      </Field>
      <Field label="Strasse">
        <Input v-model="draft.street" placeholder="Musterstrasse" />
      </Field>
      <Field label="Hausnummer">
        <Input v-model="draft.street_number" placeholder="12a" />
      </Field>
      <Field label="PLZ">
        <Input v-model="draft.zip" placeholder="8000" />
      </Field>
      <Field label="Ort">
        <Input v-model="draft.city" placeholder="Zürich" />
      </Field>
      <Field label="E-Mail">
        <Input v-model="draft.email" type="email" placeholder="info@example.com" />
      </Field>
      <Field label="Telefon">
        <Input v-model="draft.phone" placeholder="+41 79 123 45 67" />
      </Field>
      <Field label="IBAN" class="col-span-2">
        <Input v-model="draft.iban" placeholder="CH93 0000 0000 0000 0000 0" mono />
      </Field>
    </div>

    <div class="flex justify-end border-t border-line-subtle pt-4">
      <Button type="submit" variant="signal" :disabled="!dirty" :loading="saving">
        Speichern
      </Button>
    </div>
  </form>
</template>

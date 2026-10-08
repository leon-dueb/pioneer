<script setup lang="ts">
// The customer fields, without buttons: CustomerSheet (and any other place that creates a
// customer) wraps it, validates with lib/customer-form and saves.
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Textarea from '../ui/Textarea.vue'
import type { CustomerDraft, CustomerErrors } from '../../lib/customer-form'

withDefaults(
  defineProps<{
    /** Shown under the fields; pass them after a save attempt (validateCustomerDraft). */
    errors?: CustomerErrors
  }>(),
  { errors: () => ({}) }
)

const draft = defineModel<CustomerDraft>({ required: true })
</script>

<template>
  <div class="flex flex-col gap-4">
    <Field label="Name oder Firma" required :error="errors.name">
      <Input v-model="draft.name" placeholder="Muster AG" autocomplete="off" data-autofocus />
    </Field>

    <div class="grid grid-cols-2 gap-3">
      <Field label="E-Mail" :error="errors.email">
        <Input v-model="draft.email" type="email" placeholder="info@example.ch" />
      </Field>
      <Field label="Telefon">
        <Input v-model="draft.phone" type="tel" placeholder="+41 79 123 45 67" />
      </Field>
    </div>

    <div class="grid grid-cols-[1fr_6rem] gap-3">
      <Field label="Strasse">
        <Input v-model="draft.street" placeholder="Musterstrasse" />
      </Field>
      <Field label="Nr.">
        <Input v-model="draft.street_number" placeholder="12a" />
      </Field>
    </div>

    <div class="grid grid-cols-[7rem_1fr_5rem] gap-3">
      <Field label="PLZ" :error="errors.zip">
        <Input v-model="draft.zip" inputmode="numeric" placeholder="8000" />
      </Field>
      <Field label="Ort">
        <Input v-model="draft.city" placeholder="Zürich" />
      </Field>
      <Field label="Land" :error="errors.country">
        <Input v-model="draft.country" placeholder="CH" />
      </Field>
    </div>

    <Field label="Notizen" help="Nur für dich, erscheint nicht auf Rechnungen.">
      <Textarea v-model="draft.notes" rows="3" />
    </Field>
  </div>
</template>

<script setup lang="ts">
// Records the payment of an open invoice: the date it arrived and the account it went to. The
// amount is the invoice total; partial payments aren't a thing in Pioneer.
import { computed, ref } from 'vue'
import { todayIso } from '../../lib/dates'
import { formatAmount } from '../../lib/formatters'
import type { AccountType } from '../../../../shared/types'
import Button from '../ui/Button.vue'
import DatePicker from '../ui/DatePicker.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import Facts from '../ui/Facts.vue'
import Textarea from '../ui/Textarea.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'

const props = defineProps<{
  number: string
  customer: string
  amount: number
  saving?: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [payload: { date: string; account: AccountType; notes: string | null }]
}>()

const date = ref(todayIso())
const notes = ref('')
const account = ref<AccountType>('business')
const accountOptions: { value: AccountType; label: string }[] = [
  { value: 'business', label: 'Geschäftskonto' },
  { value: 'private', label: 'Privatkonto' }
]

const facts = computed(() => [
  { label: 'Rechnung', value: props.number, mono: true },
  { label: 'Kunde', value: props.customer },
  { label: 'Betrag CHF', value: formatAmount(props.amount), numeric: true }
])

function submit(): void {
  if (!date.value) return
  emit('save', { date: date.value, account: account.value, notes: notes.value.trim() || null })
}
</script>

<template>
  <Dialog :open="true" title="Zahlung erfassen" @close="emit('close')">
    <template #body>
      <form
        id="payment-dialog-form"
        class="flex flex-col gap-4"
        novalidate
        @submit.prevent="submit"
      >
        <Facts :items="facts" />
        <Field label="Eingegangen am" required>
          <DatePicker v-model="date" />
        </Field>
        <Field label="Konto">
          <SegmentedControl v-model="account" :options="accountOptions" fill />
        </Field>
        <Field label="Notiz">
          <Textarea v-model="notes" placeholder="Interne Notiz zur Zahlung" rows="2" />
        </Field>
      </form>
    </template>

    <template #footer>
      <Button variant="ghost" @click="emit('close')">Abbrechen</Button>
      <Button
        variant="signal"
        type="submit"
        form="payment-dialog-form"
        data-autofocus
        :disabled="!date"
        :loading="saving"
      >
        Zahlung erfassen
      </Button>
    </template>
  </Dialog>
</template>

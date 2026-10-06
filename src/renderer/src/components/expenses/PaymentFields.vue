<script setup lang="ts">
// How an expense was paid: at create time with the open/paid toggle, and for the edit-mode
// "Zahlung erfassen" with the status fixed to paid. A paid expense shows payment date and
// account, an open one an optional due date, never both (resolvePaymentFieldVisibility).
import { computed } from 'vue'
import type { AccountType, Settings } from '../../../../shared/types'
import type { ExpensePaymentToggleStatus } from '../../lib/expenseForm'
import { resolvePaymentFieldVisibility } from '../../lib/expenseForm'
import Field from '../ui/Field.vue'
import DatePicker from '../ui/DatePicker.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'

const props = withDefaults(
  defineProps<{
    status: ExpensePaymentToggleStatus
    paymentDate: string
    account: AccountType
    dueDate: string | null
    accounts: Settings['accounts']
    /** Hidden for the edit-mode "record a payment" reveal, where the status is fixed to 'paid'
     * by the surrounding action rather than chosen here. */
    showStatusToggle?: boolean
    disabled?: boolean
  }>(),
  { showStatusToggle: true, disabled: false }
)

const emit = defineEmits<{
  (e: 'update:status', value: ExpensePaymentToggleStatus): void
  (e: 'update:paymentDate', value: string): void
  (e: 'update:account', value: AccountType): void
  (e: 'update:dueDate', value: string | null): void
}>()

const visibility = computed(() => resolvePaymentFieldVisibility(props.status))

/** The named account the payment lands on, picked like resolveAccountForPayment does
 * (the type's default, else its first account). */
const resolvedAccountName = computed(() => {
  const match =
    props.accounts.find((entry) => entry.type === props.account && entry.is_default) ||
    props.accounts.find((entry) => entry.type === props.account)
  return match?.name ?? null
})

const statusOptions: { value: ExpensePaymentToggleStatus; label: string }[] = [
  { value: 'to_pay', label: 'Noch offen' },
  { value: 'paid', label: 'Bereits bezahlt' }
]

const accountOptions: { value: AccountType; label: string }[] = [
  { value: 'business', label: 'Geschäft' },
  { value: 'private', label: 'Privat' }
]
</script>

<template>
  <div class="space-y-4">
    <Field v-if="showStatusToggle" label="Status">
      <SegmentedControl
        :model-value="status"
        :options="statusOptions"
        :disabled="disabled"
        fill
        @update:model-value="emit('update:status', $event)"
      />
    </Field>

    <div v-if="visibility.showPaymentDate" class="grid grid-cols-2 gap-3">
      <Field label="Zahlungsdatum">
        <DatePicker
          :model-value="paymentDate"
          :disabled="disabled"
          @update:model-value="emit('update:paymentDate', $event)"
        />
      </Field>

      <Field label="Konto">
        <SegmentedControl
          :model-value="account"
          :options="accountOptions"
          :disabled="disabled"
          fill
          @update:model-value="emit('update:account', $event)"
        />
        <p v-if="resolvedAccountName" class="text-label text-ink-3 mt-1">
          Wird verbucht auf: {{ resolvedAccountName }}
        </p>
      </Field>
    </div>

    <Field v-if="visibility.showDueDate" label="Fällig am">
      <DatePicker
        :model-value="dueDate"
        clearable
        :disabled="disabled"
        @update:model-value="emit('update:dueDate', $event || null)"
      />
    </Field>
  </div>
</template>

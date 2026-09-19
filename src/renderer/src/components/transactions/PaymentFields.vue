<script setup lang="ts">
// Task 10 (Pioneer refinement): the shared "how was this paid" control block used by
// ExpenseEditor.vue both at create time (with the open/paid toggle visible) and for the
// edit-mode "Zahlung erfassen" reveal (toggle hidden, status locked to 'paid'). Field visibility
// is mutually exclusive by status — never both a payment date AND a due date at once — decided
// by the pure resolvePaymentFieldVisibility() so it's covered by a plain unit test rather than a
// component-rendering harness (see lib/expenseForm.ts).
import { computed } from 'vue'
import type { AccountType, Settings } from '../../../../shared/types'
import type { ExpensePaymentToggleStatus } from '../../lib/expenseForm'
import { resolvePaymentFieldVisibility } from '../../lib/expenseForm'
import InputField from '../ui/InputField.vue'
import Input from '../ui/input/Input.vue'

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

/** Mirrors resolveAccountForPayment's own defaulting (default-of-type, else first-of-type) so the
 * label under the Geschäft/Privat toggle shows which actual named account the payment will land
 * on, without needing a second round trip to the main process just to preview it. */
const resolvedAccountName = computed(() => {
  const match =
    props.accounts.find((entry) => entry.type === props.account && entry.is_default) ||
    props.accounts.find((entry) => entry.type === props.account)
  return match?.name ?? null
})

const toggleClass = (active: boolean): string =>
  active ? 'bg-accent text-accent-ink' : 'bg-bg-surface text-text-secondary hover:text-text-primary'
</script>

<template>
  <div class="space-y-4">
    <InputField v-if="showStatusToggle" label="Status">
      <div class="flex rounded-lg border border-border overflow-hidden h-9">
        <button
          type="button"
          class="flex-1 text-sm font-medium transition-colors"
          :class="toggleClass(status === 'to_pay')"
          :disabled="disabled"
          @click="emit('update:status', 'to_pay')"
        >
          Noch offen
        </button>
        <button
          type="button"
          class="flex-1 text-sm font-medium transition-colors border-l border-border"
          :class="toggleClass(status === 'paid')"
          :disabled="disabled"
          @click="emit('update:status', 'paid')"
        >
          Bereits bezahlt
        </button>
      </div>
    </InputField>

    <div v-if="visibility.showPaymentDate" class="grid grid-cols-2 gap-3">
      <InputField label="Zahlungsdatum">
        <Input
          type="date"
          :model-value="paymentDate"
          :disabled="disabled"
          @update:model-value="emit('update:paymentDate', String($event))"
        />
      </InputField>

      <InputField label="Konto">
        <div class="flex rounded-lg border border-border overflow-hidden h-9">
          <button
            type="button"
            class="flex-1 text-sm font-medium transition-colors"
            :class="toggleClass(account === 'business')"
            :disabled="disabled"
            @click="emit('update:account', 'business')"
          >
            Geschäft
          </button>
          <button
            type="button"
            class="flex-1 text-sm font-medium transition-colors border-l border-border"
            :class="toggleClass(account === 'private')"
            :disabled="disabled"
            @click="emit('update:account', 'private')"
          >
            Privat
          </button>
        </div>
        <p v-if="resolvedAccountName" class="text-xs text-text-muted mt-1">
          Wird verbucht auf: {{ resolvedAccountName }}
        </p>
      </InputField>
    </div>

    <InputField v-if="visibility.showDueDate" label="Fällig am (optional)">
      <Input
        type="date"
        :model-value="dueDate ?? ''"
        :disabled="disabled"
        @update:model-value="emit('update:dueDate', $event ? String($event) : null)"
      />
    </InputField>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import Button from '../ui/button/Button.vue'
import Input from '../ui/input/Input.vue'
import Modal from '../ui/Modal.vue'
import InputField from '../ui/InputField.vue'
import Textarea from '../ui/Textarea.vue'
import { formatCurrency } from '../../lib/formatters'
import type { AccountType } from '../../../../shared/types'

const props = defineProps<{
  invoice: Record<string, unknown>
  saving?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', payload: {
    date: string
    account_name: string
    account_type: AccountType
    notes: string | null
  }): void
}>()

const accounts = ref<Array<{ name: string; type: AccountType; is_default: boolean }>>([])
const accountType = ref<AccountType>('business')

const form = ref({
  date: new Date().toISOString().split('T')[0],
  notes: '',
})

const invoiceTotal = computed(() => Number(props.invoice.total ?? 0))
const invoiceNumber = computed(() => (props.invoice.number as string) || '')
const customerName = computed(
  () => (props.invoice._customerName as string) || (props.invoice.customer_name as string) || 'Kunde'
)

const defaultBusinessAccount = computed(
  () =>
    accounts.value.find((account) => account.type === 'business' && account.is_default) ||
    accounts.value.find((account) => account.type === 'business') ||
    accounts.value[0]
)

const defaultPrivateAccount = computed(
  () =>
    accounts.value.find((account) => account.type === 'private' && account.is_default) ||
    accounts.value.find((account) => account.type === 'private')
)

const resolvedAccount = computed(() => {
  if (accountType.value === 'private') {
    return defaultPrivateAccount.value || { name: 'Privatkonto', type: 'private' as const }
  }
  return defaultBusinessAccount.value || { name: 'Geschäftskonto', type: 'business' as const }
})

onMounted(async () => {
  try {
    const settings = await window.api.settings.get()
    accounts.value = settings.accounts
    accountType.value = defaultBusinessAccount.value ? 'business' : (accounts.value[0]?.type ?? 'business')
  } catch {
    // Fall back to the built-in defaults above if settings can't be loaded.
  }
})

const isValid = computed(() => !!form.value.date)

const handleConfirm = () => {
  if (!isValid.value) return
  emit('save', {
    date: form.value.date,
    account_name: resolvedAccount.value.name,
    account_type: resolvedAccount.value.type,
    notes: form.value.notes || null,
  })
}
</script>

<template>
  <Modal
    :open="true"
    title="Rechnung als bezahlt markieren"
    size="md"
    @close="emit('close')"
  >
    <template #body>
      <form id="payment-dialog-form" @submit.prevent="handleConfirm">
        <div class="space-y-5">
          <div class="rounded-lg border border-border-subtle bg-bg-surface px-4 py-3 text-sm text-text-secondary">
            <span class="font-medium text-text-primary">{{ invoiceNumber }}</span>
            <span class="mx-1">·</span>
            <span>{{ customerName }}</span>
            <span class="mx-1">·</span>
            <span class="font-medium text-text-primary">{{ formatCurrency(invoiceTotal) }}</span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputField label="Zahlungsdatum">
              <Input v-model="form.date" type="date" class="w-full" />
            </InputField>

            <InputField label="Betrag (CHF)">
              <div class="flex h-10 w-full items-center rounded-lg border border-border-subtle bg-bg-surface px-3 text-sm font-medium text-text-primary">
                {{ formatCurrency(invoiceTotal) }}
              </div>
            </InputField>
          </div>

          <InputField label="Konto">
            <div class="flex rounded-lg border border-border overflow-hidden h-10 bg-bg-surface p-0.5 gap-1">
              <button
                type="button"
                class="flex-1 rounded-md text-sm font-medium transition-colors"
                :class="accountType === 'business' ? 'bg-accent text-white' : 'border border-border-subtle text-text-secondary hover:text-text-primary'"
                @click="accountType = 'business'"
              >Geschäftskonto</button>
              <button
                type="button"
                class="flex-1 rounded-md text-sm font-medium transition-colors"
                :class="accountType === 'private' ? 'bg-accent text-white' : 'border border-border-subtle text-text-secondary hover:text-text-primary'"
                @click="accountType = 'private'"
              >Privatkonto</button>
            </div>
          </InputField>

          <InputField label="Notiz (optional)">
            <Textarea v-model="form.notes" placeholder="Interne Notiz zur Zahlung" rows="3" />
          </InputField>
        </div>
      </form>
    </template>

    <template #footer>
      <div class="w-full space-y-2">
        <Button variant="ghost" @click="emit('close')" type="button" class="w-full">Abbrechen</Button>
        <Button
          variant="primary"
          type="submit"
          form="payment-dialog-form"
          data-autofocus
          :disabled="!isValid || saving"
          :loading="saving"
          class="w-full"
        >
        Als bezahlt markieren
        </Button>
      </div>
    </template>
  </Modal>
</template>

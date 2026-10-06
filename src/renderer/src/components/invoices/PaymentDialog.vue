<script setup lang="ts">
import { todayIso } from '../../lib/dates'
import { ref, computed, onMounted } from 'vue'
import Button from '../ui/Button.vue'
import DatePicker from '../ui/DatePicker.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import Textarea from '../ui/Textarea.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { formatCurrency } from '../../lib/formatters'
import type { AccountType } from '../../../../shared/types'

const props = defineProps<{
  invoice: Record<string, unknown>
  saving?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (
    e: 'save',
    payload: {
      date: string
      account: AccountType
      notes: string | null
    }
  ): void
}>()

const accounts = ref<Array<{ name: string; type: AccountType; is_default: boolean }>>([])
const accountType = ref<AccountType>('business')
const accountOptions: { value: AccountType; label: string }[] = [
  { value: 'business', label: 'Geschäftskonto' },
  { value: 'private', label: 'Privatkonto' }
]

const form = ref({
  date: todayIso(),
  notes: ''
})

const invoiceTotal = computed(() => Number(props.invoice.total ?? 0))
const invoiceNumber = computed(() => (props.invoice.number as string) || '')
const customerName = computed(
  () =>
    (props.invoice._customerName as string) || (props.invoice.customer_name as string) || 'Kunde'
)

const defaultBusinessAccount = computed(
  () =>
    accounts.value.find((account) => account.type === 'business' && account.is_default) ||
    accounts.value.find((account) => account.type === 'business') ||
    accounts.value[0]
)

onMounted(async () => {
  try {
    const settings = await window.api.settings.get()
    accounts.value = settings.accounts
    accountType.value = defaultBusinessAccount.value
      ? 'business'
      : (accounts.value[0]?.type ?? 'business')
  } catch {
    // Fall back to the built-in defaults above if settings can't be loaded.
  }
})

const isValid = computed(() => !!form.value.date)

const handleConfirm = () => {
  if (!isValid.value) return
  emit('save', {
    date: form.value.date,
    account: accountType.value,
    notes: form.value.notes || null
  })
}
</script>

<template>
  <Dialog :open="true" title="Rechnung als bezahlt markieren" @close="emit('close')">
    <template #body>
      <form id="payment-dialog-form" @submit.prevent="handleConfirm">
        <div class="space-y-5">
          <div
            class="rounded-md border border-line-subtle bg-surface px-4 py-3 text-small text-ink-2"
          >
            <span class="font-medium text-ink">{{ invoiceNumber }}</span>
            <span class="mx-1">·</span>
            <span>{{ customerName }}</span>
            <span class="mx-1">·</span>
            <span class="font-medium text-ink">{{ formatCurrency(invoiceTotal) }}</span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Zahlungsdatum">
              <DatePicker v-model="form.date" />
            </Field>

            <Field label="Betrag">
              <div
                class="flex h-10 w-full items-center rounded-md border border-line-subtle bg-surface px-3 text-small font-medium text-ink"
              >
                {{ formatCurrency(invoiceTotal) }}
              </div>
            </Field>
          </div>

          <Field label="Konto">
            <SegmentedControl v-model="accountType" :options="accountOptions" fill />
          </Field>

          <Field label="Notiz (optional)">
            <Textarea v-model="form.notes" placeholder="Interne Notiz zur Zahlung" rows="3" />
          </Field>
        </div>
      </form>
    </template>

    <template #footer>
      <Button variant="ghost" type="button" @click="emit('close')">Abbrechen</Button>
      <Button
        variant="signal"
        type="submit"
        form="payment-dialog-form"
        data-autofocus
        :disabled="!isValid || saving"
        :loading="saving"
      >
        Als bezahlt markieren
      </Button>
    </template>
  </Dialog>
</template>

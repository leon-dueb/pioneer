<script setup lang="ts">
import { ref, computed } from 'vue'
import Button from '../ui/button/Button.vue'
import Input from '../ui/input/Input.vue'
import Modal from '../ui/Modal.vue'
import InputField from '../ui/InputField.vue'
import Textarea from '../ui/Textarea.vue'
import type { Account, Invoice } from '../../../../shared/types'

const props = defineProps<{
  invoice: Invoice
  accounts: Account[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', payload: {
    date: string
    amount: number
    account_name: string
    account_type: 'business' | 'private'
    notes?: string | null
  }): void
}>()

const defaultBusinessAccount =
  props.accounts.find((account) => account.type === 'business' && account.is_default) ||
  props.accounts.find((account) => account.type === 'business') ||
  props.accounts[0]

const accountType = ref<'business' | 'private'>('business')

const form = ref({
  date: new Date().toISOString().split('T')[0],
  amount: props.invoice.total,
  notes: '',
})

const resolvedAccount = computed(() => {
  if (accountType.value === 'private') {
    return { name: 'Privatkonto', type: 'private' as const }
  }
  return defaultBusinessAccount || { name: 'Geschäftskonto', type: 'business' as const }
})

const isValid = computed(
  () => !!form.value.date && Number(form.value.amount) >= props.invoice.total
)

const save = () => {
  if (!isValid.value) return
  emit('save', {
    date: form.value.date,
    amount: Number(form.value.amount),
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
    size="sm"
    @close="emit('close')"
  >
    <template #body>
      <div class="space-y-4">
        <p class="text-sm text-text-secondary">
          Zahlung für
          <span class="font-medium text-text-primary">{{ invoice.number }}</span>
        </p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Zahlungsdatum">
            <Input v-model="form.date" type="date" class="w-full" data-autofocus />
          </InputField>

          <InputField label="Betrag (CHF)" :error="Number(form.amount) < invoice.total ? `Mindestens ${invoice.total.toFixed(2)} CHF` : undefined">
            <Input v-model="form.amount" type="number" min="0" step="0.05" class="w-full" />
          </InputField>
        </div>

        <InputField label="Konto">
          <div class="flex rounded-lg border border-border overflow-hidden h-9">
            <button
              type="button"
              class="flex-1 text-sm font-medium transition-colors"
              :class="accountType === 'business' ? 'bg-accent text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
              @click="accountType = 'business'"
            >Geschäft</button>
            <button
              type="button"
              class="flex-1 text-sm font-medium transition-colors border-l border-border"
              :class="accountType === 'private' ? 'bg-accent text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
              @click="accountType = 'private'"
            >Privat</button>
          </div>
        </InputField>

        <InputField label="Notiz (optional)">
          <Textarea v-model="form.notes" placeholder="Interne Notiz zur Zahlung" rows="3" />
        </InputField>
      </div>
    </template>

    <template #footer>
      <Button variant="ghost" @click="emit('close')" type="button">Abbrechen</Button>
      <Button variant="primary" @click="save" :disabled="!isValid">
        Als bezahlt markieren
      </Button>
    </template>
  </Modal>
</template>

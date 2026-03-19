<script setup lang="ts">
import { ref, computed } from 'vue'
import { X } from 'lucide-vue-next'
import Button from '../ui/button/Button.vue'
import Input from '../ui/input/Input.vue'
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

const form = ref({
  date: new Date().toISOString().split('T')[0],
  amount: props.invoice.total,
  account_name: defaultBusinessAccount?.name || '',
  notes: ''
})

const selectedAccount = computed(() =>
  props.accounts.find((account) => account.name === form.value.account_name)
)

const isValid = computed(() => {
  return (
    !!form.value.date &&
    !!form.value.account_name &&
    Number(form.value.amount) >= props.invoice.total
  )
})

const save = () => {
  if (!isValid.value || !selectedAccount.value) {
    return
  }

  emit('save', {
    date: form.value.date,
    amount: Number(form.value.amount),
    account_name: form.value.account_name,
    account_type: selectedAccount.value.type,
    notes: form.value.notes || null
  })
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
  >
    <div class="bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl w-full max-w-xl flex flex-col" @click.stop>
      <div class="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-900/50">
        <h2 class="text-xl font-semibold text-white">Rechnung als bezahlt markieren</h2>
        <button
          @click="emit('close')"
          class="text-neutral-500 hover:text-white transition-colors focus:outline-none rounded-full p-1 hover:bg-neutral-800"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <div class="px-6 py-6 space-y-4">
        <p class="text-sm text-neutral-400">
          Zahlung für <span class="font-medium text-neutral-200">{{ invoice.number }}</span>
        </p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Zahlungsdatum</label>
            <Input v-model="form.date" type="date" />
          </div>

          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Betrag (CHF)</label>
            <Input v-model="form.amount" type="number" min="0" step="0.05" />
            <p v-if="Number(form.amount) < invoice.total" class="text-xs text-red-400">
              Betrag muss mindestens {{ invoice.total.toFixed(2) }} CHF sein.
            </p>
          </div>
        </div>

        <div class="space-y-1.5">
          <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Konto</label>
          <select
            v-model="form.account_name"
            class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
          >
            <option v-for="account in accounts" :key="account.name" :value="account.name">
              {{ account.name }} ({{ account.type === 'business' ? 'Geschäftlich' : 'Privat' }})
            </option>
          </select>
        </div>

        <div class="space-y-1.5">
          <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Notiz (optional)</label>
          <textarea
            v-model="form.notes"
            rows="3"
            class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors resize-none"
            placeholder="Interne Notiz zur Zahlung"
          ></textarea>
        </div>
      </div>

      <div class="px-6 py-4 border-t border-neutral-800 bg-neutral-950/80 flex justify-end items-center gap-3">
        <Button variant="outline" @click="emit('close')" type="button">Abbrechen</Button>
        <Button @click="save" :disabled="!isValid">Als bezahlt markieren</Button>
      </div>
    </div>
  </div>
</template>

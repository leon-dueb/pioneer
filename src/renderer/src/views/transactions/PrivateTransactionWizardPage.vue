<script setup lang="ts">
// Task 10 (Pioneer refinement): compact single form for a private deposit/withdrawal — direction,
// date, amount, account, all visible at once (replaces the previous 3-step wizard; the filename
// and both route entries, /buchung/privat/neu and this page's own edit-less create flow, are
// unchanged — no router.ts edit needed).
//
// This writes a `private_einlage`/`private_entnahme` transaction through the ordinary
// transactions.create IPC call (same as before) — buildOverviewReport/computeYearEndFigures in
// src/main/services/reports.ts only ever match `type = 'income'` or
// `type IN ('expense','capital_expenditure')`, so a private transfer's `type` alone keeps it out
// of every paid business cash-flow figure; verified by reading both functions, not assumed.
import { computed, reactive, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import type { Settings } from '../../../../shared/types'
import type { TransactionCreateInput } from '../../../../shared/contracts'
import PageHeader from '../../components/PageHeader.vue'
import Button from '../../components/ui/button/Button.vue'
import InputField from '../../components/ui/InputField.vue'
import Input from '../../components/ui/input/Input.vue'
import Select from '../../components/ui/Select.vue'
import DatePicker from '../../components/ui/DatePicker.vue'
import Textarea from '../../components/ui/Textarea.vue'

type SourceType = 'transactions' | 'invoices' | 'expenses' | 'dashboard'
type PrivateDirection = 'einlage' | 'entnahme'

const route = useRoute()
const router = useRouter()
const { showError, showSuccess } = useFeedback()
const dialog = useDialog()

const saving = ref(false)
const accounts = ref<Settings['accounts']>([])

const form = reactive({
  direction: 'einlage' as PrivateDirection,
  date: new Date().toISOString().split('T')[0],
  amount: null as number | null,
  account_name: '',
  notes: ''
})

const source = computed<SourceType>(() => {
  const querySource = route.query.source
  if (querySource === 'invoices') return 'invoices'
  if (querySource === 'expenses') return 'expenses'
  if (querySource === 'dashboard') return 'dashboard'
  return 'transactions'
})

const backTarget = computed(() => {
  if (source.value === 'invoices') return '/invoices'
  if (source.value === 'expenses') return '/expenses'
  if (source.value === 'dashboard') return '/dashboard'
  return '/transactions'
})

const accountOptions = computed(() => accounts.value.map((a) => ({ value: a.name, label: a.name })))
const setAccount = (value: string | number | null) => {
  form.account_name = value === null ? '' : String(value)
}

const canSave = computed(
  () =>
    !!form.date && !!form.account_name && Number.isFinite(form.amount) && Number(form.amount) > 0
)

const hasUnsavedChanges = computed(
  () => Number(form.amount || 0) > 0 || form.notes.trim().length > 0
)

const typeLabel = computed(() =>
  form.direction === 'einlage' ? 'Privateinlage' : 'Privatentnahme'
)

const initialize = async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  const defaultBusiness =
    accounts.value.find((item) => item.type === 'business' && item.is_default) ||
    accounts.value.find((item) => item.type === 'business') ||
    accounts.value[0]

  form.account_name = defaultBusiness?.name || ''
}

const cancel = async () => {
  await router.push(backTarget.value)
}

const save = async () => {
  if (!canSave.value || saving.value) return

  const selectedAccount = accounts.value.find((item) => item.name === form.account_name)

  const payload: TransactionCreateInput = {
    date: form.date,
    amount: Number(form.amount),
    type: form.direction === 'einlage' ? 'private_einlage' : 'private_entnahme',
    business_use_percent: 100,
    category_name: null,
    is_deductible: 1,
    account_name: form.account_name || null,
    account_type: selectedAccount?.type || 'business',
    invoice_id: null,
    project_id: null,
    description: typeLabel.value,
    notes: form.notes.trim() || null,
    file_path: null,
    ocr_raw: null,
    payment_status: null
  }

  try {
    saving.value = true
    await window.api.transactions.create(payload)
    showSuccess('Private Buchung gespeichert.')
    await router.push(backTarget.value)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Buchung konnte nicht gespeichert werden: ${message}`)
  } finally {
    saving.value = false
  }
}

initialize()

onBeforeRouteLeave(async () => {
  if (!hasUnsavedChanges.value || saving.value) return true
  return await dialog.confirm({
    title: 'Ungespeicherte Änderungen',
    message: 'Du hast ungespeicherte Änderungen. Möchtest du die Seite wirklich verlassen?',
    confirmText: 'Verlassen',
    cancelText: 'Bleiben',
    variant: 'danger'
  })
})
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-xl mx-auto space-y-6 overflow-y-auto">
    <PageHeader
      title="Private Buchung"
      subtitle="Privateinlage oder Privatentnahme — ein kompaktes Formular."
    >
      <template #actions>
        <Button variant="secondary" @click="cancel">Abbrechen</Button>
      </template>
    </PageHeader>

    <section class="bg-surface border border-line-subtle rounded-md rounded-md p-6 space-y-5">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          class="text-left rounded-md border px-4 py-3 transition-colors"
          :class="
            form.direction === 'einlage'
              ? 'border-signal-text bg-signal-wash'
              : 'border-line-subtle hover:border-line'
          "
          @click="form.direction = 'einlage'"
        >
          <p class="text-small font-semibold text-ink">Privateinlage</p>
          <p class="text-label text-ink-2 mt-1">Du legst privates Geld ins Geschäft ein.</p>
        </button>
        <button
          type="button"
          class="text-left rounded-md border px-4 py-3 transition-colors"
          :class="
            form.direction === 'entnahme'
              ? 'border-signal-text bg-signal-wash'
              : 'border-line-subtle hover:border-line'
          "
          @click="form.direction = 'entnahme'"
        >
          <p class="text-small font-semibold text-ink">Privatentnahme</p>
          <p class="text-label text-ink-2 mt-1">Du entnimmst Geld aus dem Geschäft privat.</p>
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <InputField label="Datum" required>
          <DatePicker v-model="form.date" />
        </InputField>

        <InputField label="Betrag (CHF)" required>
          <Input
            :model-value="form.amount"
            type="number"
            min="0.01"
            step="0.05"
            placeholder="0.00"
            class="w-full"
            @update:model-value="
              form.amount = $event === '' || $event === null ? null : Number($event)
            "
          />
        </InputField>
      </div>

      <InputField label="Konto" required>
        <Select
          :model-value="form.account_name || null"
          :options="accountOptions"
          @update:model-value="setAccount"
        />
      </InputField>

      <InputField label="Notiz (optional)">
        <Textarea v-model="form.notes" rows="3" placeholder="Zweck oder Anmerkung…" />
      </InputField>
    </section>

    <section class="flex items-center justify-end gap-2">
      <Button variant="secondary" @click="cancel">Abbrechen</Button>
      <Button variant="primary" :disabled="!canSave || saving" @click="save">
        {{ saving ? 'Speichert…' : 'Speichern' }}
      </Button>
    </section>
  </div>
</template>

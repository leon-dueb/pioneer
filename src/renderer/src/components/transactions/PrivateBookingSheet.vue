<script setup lang="ts">
// A private deposit or withdrawal, created or edited in a sheet over Buchungen. It is an ordinary
// transaction of type private_einlage/private_entnahme; the reports only count 'income', 'expense'
// and 'capital_expenditure', so its type alone keeps it out of every business figure.
import { computed, reactive, ref, watch } from 'vue'
import type { Settings, Transaction } from '../../../../shared/types'
import type { TransactionCreateInput } from '../../../../shared/contracts'
import { todayIso } from '../../lib/dates'
import { useFeedback } from '../../composables/useFeedback'
import { useShortcut } from '../../composables/useShortcuts'
import Sheet from '../ui/Sheet.vue'
import Button from '../ui/Button.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Select from '../ui/Select.vue'
import DatePicker from '../ui/DatePicker.vue'
import Textarea from '../ui/Textarea.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { errorMessage } from '../../lib/error-message'

type Direction = 'private_einlage' | 'private_entnahme'

const props = defineProps<{
  /** The booking to edit; null records a new one. */
  transaction: Transaction | null
}>()

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  saved: [transaction: Transaction]
}>()

const { showError, showSuccess } = useFeedback()

const DIRECTIONS: { value: Direction; label: string }[] = [
  { value: 'private_einlage', label: 'Privateinlage' },
  { value: 'private_entnahme', label: 'Privatentnahme' }
]

const HINTS: Record<Direction, string> = {
  private_einlage: 'Du legst privates Geld ins Geschäft ein.',
  private_entnahme: 'Du nimmst Geld aus dem Geschäft für dich privat.'
}

const accounts = ref<Settings['accounts']>([])
const saving = ref(false)
const form = reactive({
  direction: 'private_einlage' as Direction,
  date: todayIso(),
  amount: null as number | null,
  account_name: '',
  description: '',
  notes: ''
})

const formEl = ref<HTMLFormElement | null>(null)
// The form as reset() left it; anything else is unsaved input the sheet asks about before closing.
const baseline = ref<string | null>(null)
const snapshot = (): string => JSON.stringify(form)
const dirty = computed(() => baseline.value !== null && snapshot() !== baseline.value)
const editing = computed(() => props.transaction !== null)
const typeLabel = computed(
  () => DIRECTIONS.find((entry) => entry.value === form.direction)?.label ?? ''
)
const accountOptions = computed(() =>
  accounts.value.map((account) => ({ value: account.name, label: account.name }))
)
const canSave = computed(
  () =>
    !!form.date && !!form.account_name && Number.isFinite(form.amount) && Number(form.amount) > 0
)

function defaultAccount(): string {
  const list = accounts.value
  const account =
    list.find((entry) => entry.type === 'business' && entry.is_default) ||
    list.find((entry) => entry.type === 'business') ||
    list[0]
  return account?.name ?? ''
}

// The description defaulted to the direction's name; show such a description as empty, so
// switching the direction renames the booking with it.
function ownDescription(description: string | null): string {
  const text = description?.trim() ?? ''
  return DIRECTIONS.some((entry) => entry.label === text) ? '' : text
}

async function reset(): Promise<void> {
  baseline.value = null
  if (accounts.value.length === 0) {
    accounts.value = (await window.api.settings.get()).accounts
  }
  const booking = props.transaction
  form.direction = booking?.type === 'private_entnahme' ? 'private_entnahme' : 'private_einlage'
  form.date = booking?.date ?? todayIso()
  form.amount = booking?.amount ?? null
  form.account_name = booking?.account_name || defaultAccount()
  form.description = ownDescription(booking?.description ?? null)
  form.notes = booking?.notes ?? ''
  baseline.value = snapshot()
}

// Immediate: the Erfassen menu mounts the page with the sheet already open.
watch(
  open,
  (isOpen) => {
    if (isOpen) void reset()
  },
  { immediate: true }
)

async function save(): Promise<void> {
  // A second ⌘S during the closing animation must not book it again.
  if (!open.value || !canSave.value || saving.value) return
  const account = accounts.value.find((entry) => entry.name === form.account_name)
  const fields = {
    date: form.date,
    amount: Number(form.amount),
    type: form.direction,
    account_name: form.account_name || null,
    account_type: account?.type ?? 'business',
    description: form.description.trim() || typeLabel.value,
    notes: form.notes.trim() || null
  }

  saving.value = true
  try {
    let saved: Transaction
    if (props.transaction) {
      saved = await window.api.transactions.update(props.transaction.id, fields)
    } else {
      const input: TransactionCreateInput = {
        ...fields,
        business_use_percent: 100,
        category_name: null,
        is_deductible: 1,
        invoice_id: null,
        project_id: null,
        file_path: null,
        ocr_raw: null,
        payment_status: null
      }
      saved = await window.api.transactions.create(input)
    }
    showSuccess(`${typeLabel.value} gespeichert.`)
    emit('saved', saved)
    open.value = false
  } catch (error) {
    const message = errorMessage(error)
    showError(`Buchung konnte nicht gespeichert werden: ${message}`)
  } finally {
    saving.value = false
  }
}

useShortcut('save', () => void save(), {
  overlay: () => formEl.value?.closest('[role="dialog"]')
})
</script>

<template>
  <Sheet
    v-model:open="open"
    :dirty="dirty"
    :title="editing ? 'Privatbuchung bearbeiten' : 'Privatbuchung erfassen'"
  >
    <form
      id="private-booking-form"
      ref="formEl"
      class="space-y-4"
      novalidate
      @submit.prevent="save"
    >
      <Field label="Richtung" :help="HINTS[form.direction]">
        <SegmentedControl v-model="form.direction" :options="DIRECTIONS" fill />
      </Field>

      <div class="grid grid-cols-2 gap-3">
        <Field label="Datum" required>
          <DatePicker v-model="form.date" />
        </Field>
        <Field label="Betrag" required>
          <Input
            amount
            data-autofocus
            :model-value="form.amount"
            type="number"
            min="0.01"
            placeholder="0.00"
            @update:model-value="form.amount = $event === '' ? null : Number($event)"
          />
        </Field>
      </div>

      <Field label="Konto" required>
        <Select
          :model-value="form.account_name || null"
          :options="accountOptions"
          @update:model-value="form.account_name = $event === null ? '' : String($event)"
        />
      </Field>

      <Field label="Beschreibung">
        <Input v-model="form.description" :placeholder="typeLabel" />
      </Field>

      <Field label="Notiz">
        <Textarea v-model="form.notes" rows="3" placeholder="Zweck oder Anmerkung" />
      </Field>
    </form>

    <template #footer>
      <Button variant="ghost" @click="open = false">Abbrechen</Button>
      <Button
        type="submit"
        form="private-booking-form"
        variant="signal"
        :disabled="!canSave"
        :loading="saving"
      >
        Speichern
      </Button>
    </template>
  </Sheet>
</template>

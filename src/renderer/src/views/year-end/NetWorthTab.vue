<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from '../../components/ui/Button.vue'
import Field from '../../components/ui/Field.vue'
import Input from '../../components/ui/Input.vue'
import Textarea from '../../components/ui/Textarea.vue'
import { formatAmount } from '../../lib/formatters'
import FigureRow from './FigureRow.vue'

export type SnapshotForm = {
  bank_balance: number
  receivables_end: number
  supplier_payables: number
  notes: string
}

const props = defineProps<{
  isFinalized: boolean
  assetBookValueActive: number
  computedReceivablesCurrent: number
  saving: boolean
  activeYear: number
}>()

const form = defineModel<SnapshotForm>({ required: true })

const emit = defineEmits<{
  save: []
}>()

type AmountKey = 'bank_balance' | 'receivables_end' | 'supplier_payables'
const amountKeys: AmountKey[] = ['bank_balance', 'receivables_end', 'supplier_payables']

function parseAmount(raw: string): number {
  const value = Number.parseFloat(raw)
  return Number.isFinite(value) ? value : 0
}

// The fields keep what was typed, so clearing one doesn't snap it to 0 mid-edit.
const drafts = ref<Record<AmountKey, string>>({
  bank_balance: form.value.bank_balance.toFixed(2),
  receivables_end: form.value.receivables_end.toFixed(2),
  supplier_payables: form.value.supplier_payables.toFixed(2)
})

watch(form, (value) => {
  for (const key of amountKeys) {
    if (parseAmount(drafts.value[key]) !== value[key]) drafts.value[key] = value[key].toFixed(2)
  }
})

function setAmount(key: AmountKey, raw: string): void {
  drafts.value[key] = raw
  form.value = { ...form.value, [key]: parseAmount(raw) }
}

const businessNetWorth = computed(
  () =>
    form.value.bank_balance +
    form.value.receivables_end -
    form.value.supplier_payables +
    props.assetBookValueActive
)
</script>

<template>
  <section class="flex max-w-measure flex-col gap-6">
    <p class="text-small text-ink-2">
      Bestände per 31.12.{{ activeYear }}. Sie fliessen in Umsatz, Geschäftsausgaben und
      Vermögenslage ein.
    </p>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field label="Bankguthaben">
        <Input
          amount
          type="number"
          step="0.01"
          :model-value="drafts.bank_balance"
          :disabled="isFinalized"
          @update:model-value="setAmount('bank_balance', $event)"
        />
      </Field>

      <Field label="Lieferantenverbindlichkeiten">
        <Input
          amount
          type="number"
          step="0.01"
          :model-value="drafts.supplier_payables"
          :disabled="isFinalized"
          @update:model-value="setAmount('supplier_payables', $event)"
        />
      </Field>

      <Field
        label="Kundenguthaben"
        :help="`Aus offenen Rechnungen gerechnet: CHF ${formatAmount(computedReceivablesCurrent)}`"
      >
        <Input
          amount
          type="number"
          step="0.01"
          :model-value="drafts.receivables_end"
          :disabled="isFinalized"
          @update:model-value="setAmount('receivables_end', $event)"
        />
      </Field>

      <div class="flex items-start pt-6">
        <Button
          variant="ghost"
          size="sm"
          :disabled="isFinalized"
          @click="setAmount('receivables_end', computedReceivablesCurrent.toFixed(2))"
        >
          Gerechneten Wert übernehmen
        </Button>
      </div>

      <Field label="Notizen" class="md:col-span-2">
        <Textarea
          :model-value="form.notes"
          rows="3"
          :disabled="isFinalized"
          @update:model-value="form = { ...form, notes: $event }"
        />
      </Field>
    </div>

    <div>
      <FigureRow label="Bankguthaben" :amount="form.bank_balance" />
      <FigureRow label="+ Kundenguthaben" :amount="form.receivables_end" />
      <FigureRow label="− Lieferantenverbindlichkeiten" :amount="form.supplier_payables" />
      <FigureRow label="+ Aktive Anlagen (Buchwert)" :amount="assetBookValueActive" />
      <FigureRow label="Geschäftsvermögen netto" :amount="businessNetWorth" total />
    </div>

    <div v-if="!isFinalized">
      <Button :disabled="saving" :loading="saving" @click="emit('save')">
        Abschlusswerte speichern
      </Button>
    </div>
  </section>
</template>

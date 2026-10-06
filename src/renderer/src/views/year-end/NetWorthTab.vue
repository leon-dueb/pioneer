<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from '../../components/ui/Button.vue'
import { formatCurrency } from '../../lib/formatters'

export type SnapshotForm = {
  bank_balance: number
  receivables_end: number
  supplier_payables: number
  notes: string
}

const props = defineProps<{
  modelValue: SnapshotForm
  isFinalized: boolean
  assetBookValueActive: number
  computedReceivablesCurrent: number
  saving: boolean
  activeYear: number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: SnapshotForm]
  save: []
  finalize: []
  unfinalize: []
}>()

const form = ref<SnapshotForm>({ ...props.modelValue })

watch(
  () => props.modelValue,
  (val) => {
    form.value = { ...val }
  },
  { deep: true }
)

watch(
  form,
  (val) => {
    emit('update:modelValue', { ...val })
  },
  { deep: true }
)

const businessNetWorth = computed(
  () =>
    form.value.bank_balance +
    form.value.receivables_end -
    form.value.supplier_payables +
    props.assetBookValueActive
)

function applyComputedReceivables() {
  form.value = { ...form.value, receivables_end: props.computedReceivablesCurrent }
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-body font-semibold text-ink">Vermögenslage per 31.12.{{ activeYear }}</h2>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="flex flex-col gap-1.5">
        <label class="text-small font-medium text-ink">Bankguthaben</label>
        <input
          v-model.number="form.bank_balance"
          type="number"
          step="0.01"
          :disabled="isFinalized"
          class="h-9 w-full rounded-md px-3 py-2 text-small bg-surface text-ink border border-line-control focus:outline-none focus:ring-2 focus:ring-focus-ring focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-mono tabular-nums"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between">
          <label class="text-small font-medium text-ink">Kundenguthaben Ende Jahr</label>
          <button
            class="text-label text-signal-text hover:underline disabled:opacity-50"
            :disabled="isFinalized"
            @click="applyComputedReceivables"
          >
            Berechnet übernehmen ({{ formatCurrency(computedReceivablesCurrent) }})
          </button>
        </div>
        <input
          v-model.number="form.receivables_end"
          type="number"
          step="0.01"
          :disabled="isFinalized"
          class="h-9 w-full rounded-md px-3 py-2 text-small bg-surface text-ink border border-line-control focus:outline-none focus:ring-2 focus:ring-focus-ring focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-mono tabular-nums"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="text-small font-medium text-ink">Lieferantenverbindlichkeiten</label>
        <input
          v-model.number="form.supplier_payables"
          type="number"
          step="0.01"
          :disabled="isFinalized"
          class="h-9 w-full rounded-md px-3 py-2 text-small bg-surface text-ink border border-line-control focus:outline-none focus:ring-2 focus:ring-focus-ring focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-mono tabular-nums"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="text-small font-medium text-ink">Notizen</label>
        <textarea
          v-model="form.notes"
          rows="3"
          :disabled="isFinalized"
          class="w-full rounded-md px-3 py-2 text-small bg-surface text-ink border border-line-control focus:outline-none focus:ring-2 focus:ring-focus-ring focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed resize-y min-h-[80px] max-h-[200px]"
        />
      </div>
    </div>

    <div class="bg-surface border border-line rounded-md p-4 space-y-2">
      <div class="flex items-center justify-between text-small">
        <span class="text-ink-2">Aktive Anlagen (Buchwert)</span>
        <span class="font-mono tabular-nums text-ink">{{
          formatCurrency(assetBookValueActive)
        }}</span>
      </div>
      <div class="flex items-center justify-between border-t border-line-subtle pt-2">
        <span class="text-small text-ink-2">Geschäftsvermögen netto</span>
        <span class="text-heading font-semibold font-mono tabular-nums text-ink">{{
          formatCurrency(businessNetWorth)
        }}</span>
      </div>
    </div>

    <div class="flex flex-wrap gap-3">
      <Button
        variant="signal"
        :disabled="saving || isFinalized"
        :loading="saving"
        @click="emit('save')"
      >
        Snapshot speichern
      </Button>

      <Button :disabled="saving || isFinalized" @click="emit('finalize')"> Finalisieren </Button>

      <Button variant="ghost" :disabled="saving || !isFinalized" @click="emit('unfinalize')">
        Finalisierung aufheben
      </Button>
    </div>
  </div>
</template>

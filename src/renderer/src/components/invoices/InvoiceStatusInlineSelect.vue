<script setup lang="ts">
import { computed, ref } from 'vue'
import InlineSelect, { type InlineSelectOption } from '../ui/InlineSelect.vue'
import { useFeedback } from '../../composables/useFeedback'
import type { AccountType } from '../../../../shared/types'

const props = withDefaults(
  defineProps<{
    invoice: Record<string, unknown>
    paymentAccountName?: string | null
    paymentAccountType?: AccountType | null
    disabled?: boolean
    align?: 'start' | 'end'
  }>(),
  {
    paymentAccountName: null,
    paymentAccountType: null,
    disabled: false,
    align: 'start',
  }
)

const emit = defineEmits<{
  (e: 'updated', invoice: Record<string, unknown>): void
}>()

const { showError } = useFeedback()
const saving = ref(false)

const todayIso = new Date().toISOString().slice(0, 10)

const baseStatus = computed(() => (props.invoice.status as string) || 'draft')

const effectiveStatus = computed(() => {
  const dueDate = props.invoice.due_date as string | null
  if (baseStatus.value === 'sent' && dueDate && dueDate < todayIso) {
    return 'overdue'
  }
  return baseStatus.value
})

const options = computed<InlineSelectOption[]>(() => {
  if (effectiveStatus.value === 'draft') {
    return [
      { value: 'draft', label: 'Entwurf', variant: 'neutral' },
      { value: 'sent', label: 'Offen', variant: 'info' },
      { value: 'cancelled', label: 'Storniert', variant: 'neutral' },
    ]
  }

  if (effectiveStatus.value === 'sent' || effectiveStatus.value === 'overdue') {
    return [
      {
        value: effectiveStatus.value,
        label: effectiveStatus.value === 'overdue' ? 'Ueberfaellig' : 'Offen',
        variant: effectiveStatus.value === 'overdue' ? 'danger' : 'info',
      },
      { value: 'paid', label: 'Bezahlt', variant: 'success' },
      { value: 'cancelled', label: 'Storniert', variant: 'neutral' },
    ]
  }

  if (effectiveStatus.value === 'paid') {
    return [
      { value: 'paid', label: 'Bezahlt', variant: 'success' },
      { value: 'sent', label: 'Offen', variant: 'info' },
    ]
  }

  return [{ value: 'cancelled', label: 'Storniert', variant: 'neutral' }]
})

async function applyStatusChange(nextStatus: string) {
  const invoiceId = Number(props.invoice.id)
  if (!invoiceId || saving.value) return

  const currentEffective = effectiveStatus.value
  if (nextStatus === currentEffective) return
  if (currentEffective === 'overdue' && nextStatus === 'sent') return

  saving.value = true
  try {
    if (nextStatus === 'paid') {
      if (!props.paymentAccountName || !props.paymentAccountType) {
        showError('Bitte ein Standardkonto fuer Zahlung hinterlegen.')
        return
      }

      const result = await window.api.invoices.markPaid(invoiceId, {
        date: todayIso,
        amount: Number(props.invoice.total ?? 0),
        account_name: props.paymentAccountName,
        account_type: props.paymentAccountType,
        notes: 'Schnellstatus',
      })
      emit('updated', result.invoice as unknown as Record<string, unknown>)
      return
    }

    if (baseStatus.value === 'paid' && nextStatus === 'sent') {
      const updated = await window.api.invoices.undoPayment(invoiceId)
      emit('updated', updated as unknown as Record<string, unknown>)
      return
    }

    if (nextStatus === 'sent') {
      const updated = await window.api.invoices.markSent(invoiceId)
      emit('updated', updated as unknown as Record<string, unknown>)
      return
    }

    if (nextStatus === 'cancelled') {
      const updated = await window.api.invoices.cancel(invoiceId)
      emit('updated', updated as unknown as Record<string, unknown>)
      return
    }
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Statuswechsel fehlgeschlagen.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <InlineSelect
    :model-value="effectiveStatus"
    :options="options"
    :align="align"
    :disabled="disabled || saving"
    @update:model-value="applyStatusChange"
  />
</template>
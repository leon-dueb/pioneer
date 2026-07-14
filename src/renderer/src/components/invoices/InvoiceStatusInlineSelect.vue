<script setup lang="ts">
import { computed, ref } from 'vue'
import InlineSelect, { type InlineSelectOption } from '../ui/InlineSelect.vue'
import { useFeedback } from '../../composables/useFeedback'
import { getEffectiveInvoiceStatus } from '../../lib/invoice-status'
import { invoiceStatusLabel, invoiceStatusVariant } from '../../lib/formatters'
import PaymentDialog from './PaymentDialog.vue'

const props = withDefaults(
  defineProps<{
    invoice: Record<string, unknown>
    disabled?: boolean
    align?: 'start' | 'end'
  }>(),
  {
    disabled: false,
    align: 'start',
  }
)

const emit = defineEmits<{
  (e: 'updated', invoice: Record<string, unknown>): void
}>()

const { showError } = useFeedback()
const saving = ref(false)
const showPaymentDialog = ref(false)

const todayIso = new Date().toISOString().slice(0, 10)

const baseStatus = computed(() => (props.invoice.status as string) || 'draft')

const effectiveStatus = computed(() =>
  getEffectiveInvoiceStatus(
    { status: baseStatus.value, due_date: props.invoice.due_date as string | null },
    todayIso
  )
)

const options = computed<InlineSelectOption[]>(() => {
  if (effectiveStatus.value === 'draft') {
    return [
      { value: 'draft', label: invoiceStatusLabel.draft, variant: invoiceStatusVariant.draft },
      { value: 'sent', label: invoiceStatusLabel.sent, variant: invoiceStatusVariant.sent },
      { value: 'cancelled', label: invoiceStatusLabel.cancelled, variant: invoiceStatusVariant.cancelled },
    ]
  }

  if (effectiveStatus.value === 'sent' || effectiveStatus.value === 'overdue') {
    return [
      {
        value: effectiveStatus.value,
        label: invoiceStatusLabel[effectiveStatus.value],
        variant: invoiceStatusVariant[effectiveStatus.value],
      },
      { value: 'paid', label: invoiceStatusLabel.paid, variant: invoiceStatusVariant.paid },
      { value: 'cancelled', label: invoiceStatusLabel.cancelled, variant: invoiceStatusVariant.cancelled },
    ]
  }

  if (effectiveStatus.value === 'paid') {
    return [
      { value: 'paid', label: invoiceStatusLabel.paid, variant: invoiceStatusVariant.paid },
      { value: 'sent', label: invoiceStatusLabel.sent, variant: invoiceStatusVariant.sent },
    ]
  }

  return [{ value: 'cancelled', label: invoiceStatusLabel.cancelled, variant: invoiceStatusVariant.cancelled }]
})

async function applyStatusChange(nextStatus: string) {
  const invoiceId = Number(props.invoice.id)
  if (!invoiceId || saving.value) return

  const currentEffective = effectiveStatus.value
  if (nextStatus === currentEffective) return
  if (currentEffective === 'overdue' && nextStatus === 'sent') return

  if (nextStatus === 'paid') {
    showPaymentDialog.value = true
    return
  }

  saving.value = true
  try {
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

async function confirmPayment(payload: {
  date: string
  account_name: string
  account_type: 'business' | 'private'
  notes: string | null
}) {
  const invoiceId = Number(props.invoice.id)
  if (!invoiceId || saving.value) return

  saving.value = true
  try {
    const result = await window.api.invoices.markPaid(invoiceId, {
      date: payload.date,
      amount: Number(props.invoice.total ?? 0),
      account_name: payload.account_name,
      account_type: payload.account_type,
      notes: payload.notes,
    })
    emit('updated', result.invoice as unknown as Record<string, unknown>)
    showPaymentDialog.value = false
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Zahlung konnte nicht erfasst werden.')
  } finally {
    saving.value = false
  }
}

function cancelPayment() {
  showPaymentDialog.value = false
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

  <PaymentDialog
    v-if="showPaymentDialog"
    :invoice="invoice"
    :saving="saving"
    @close="cancelPayment"
    @save="confirmPayment"
  />
</template>
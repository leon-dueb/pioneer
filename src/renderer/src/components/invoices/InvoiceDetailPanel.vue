<script setup lang="ts">
// Task 9 (Pioneer refinement): rebuilt on RecordDetail.vue (Task 8's shared detail chrome)
// instead of EntityDetailBase.vue — the mockup's invoice detail (detail-header/detail-actions +
// document-field) needs a header actions row of explicit state-appropriate buttons rather than
// EntityDetailBase's fixed edit/delete icon pair. Status changes (Als versendet markieren /
// Zahlung erfassen / Zahlung rückgängig machen / Stornieren / Storno aufheben) used to live behind
// InvoiceStatusInlineSelect's single dropdown (which bundled "paid" in as just another option);
// that component is now deleted and its transition calls live directly here as explicit buttons.
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import RecordDetail from '../ui/RecordDetail.vue'
import InvoiceDocumentActions from './InvoiceDocumentActions.vue'
import InvoiceDetailAddon from './InvoiceDetailAddon.vue'
import InlineSelect, { type InlineSelectOption } from '../ui/InlineSelect.vue'
import StatusPill from '../ui/StatusPill.vue'
import Button from '../ui/button/Button.vue'
import PaymentDialog from './PaymentDialog.vue'
import {
  formatCurrency,
  formatDate,
  invoiceStatusLabel,
  invoiceStatusVariant
} from '../../lib/formatters'
import { getEffectiveInvoiceStatus } from '../../lib/invoice-status'
import { getInvoiceDisplayStatus } from '../../lib/due-status'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import type { Invoice, Project } from '../../../../shared/types'

const props = defineProps<{
  invoice: Record<string, unknown> | null
  projects?: Project[]
  /** Only relevant for the mobile SidePanel variant. */
  showBack?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'deleted', id: number): void
  (e: 'updated', row: Record<string, unknown>): void
}>()

const router = useRouter()
const dialog = useDialog()
const { showError, showSuccess } = useFeedback()

const busy = ref(false)
const showPaymentDialog = ref(false)

const todayIso = new Date().toISOString().slice(0, 10)

const title = computed(() => {
  if (!props.invoice) return ''
  const description = (props.invoice.description as string | null) || ''
  if (description.trim()) return description
  return (props.invoice.number as string) || `Rechnung #${props.invoice.id as number}`
})

const baseStatus = computed(() => (props.invoice?.status as string) || 'draft')
const source = computed(() => (props.invoice?.source as string) || 'generated')
const isImported = computed(() => source.value === 'imported')

const effectiveStatus = computed(() => {
  if (!props.invoice) return 'draft'
  return getEffectiveInvoiceStatus(
    { status: baseStatus.value, due_date: props.invoice.due_date as string | null },
    todayIso
  )
})

const displayStatus = computed(() =>
  getInvoiceDisplayStatus(
    { status: baseStatus.value, due_date: props.invoice?.due_date as string | null },
    todayIso
  )
)

const canEdit = computed(
  () => baseStatus.value !== 'paid' && baseStatus.value !== 'cancelled' && !isImported.value
)
const canDelete = computed(() => baseStatus.value === 'draft' || baseStatus.value === 'cancelled')

const projectOptions = computed<InlineSelectOption[]>(() => [
  { value: '__none__', label: 'Kein Projekt', variant: 'neutral' },
  ...(props.projects ?? []).map((entry) => ({
    value: entry.id,
    label: entry.name,
    variant: 'neutral' as const
  }))
])
const selectedProject = computed(() => (props.invoice?.project_id as string | null) ?? '__none__')
const projectSaving = ref(false)

function asInvoiceId(): number | null {
  const id = props.invoice?.id
  return typeof id === 'number' ? id : null
}

function openEdit(): void {
  const id = asInvoiceId()
  if (!id) return
  if (!canEdit.value) {
    showError(
      isImported.value
        ? 'Importierte Rechnungen können nicht bearbeitet werden.'
        : 'Diese Rechnung ist schreibgeschützt.'
    )
    return
  }
  router.push(`/invoices/${id}/edit?source=invoices`)
}

async function markSent(): Promise<void> {
  const id = asInvoiceId()
  if (!id || busy.value) return
  busy.value = true
  try {
    const updated = await window.api.invoices.markSent(id)
    emit('updated', updated as unknown as Record<string, unknown>)
    showSuccess('Rechnung als versendet markiert.')
  } catch (error) {
    showError(
      error instanceof Error ? error.message : 'Konnte nicht als versendet markiert werden.'
    )
  } finally {
    busy.value = false
  }
}

async function cancelInvoice(): Promise<void> {
  const id = asInvoiceId()
  if (!id || busy.value) return
  const confirmed = await dialog.confirm({
    title: 'Rechnung stornieren',
    message:
      'Die Rechnung wird als storniert markiert. Das kann über "Storno aufheben" rückgängig gemacht werden.',
    confirmText: 'Stornieren',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!confirmed) return

  busy.value = true
  try {
    const updated = await window.api.invoices.cancel(id)
    emit('updated', updated as unknown as Record<string, unknown>)
    showSuccess('Rechnung storniert.')
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Stornieren fehlgeschlagen.')
  } finally {
    busy.value = false
  }
}

async function uncancelInvoice(): Promise<void> {
  const id = asInvoiceId()
  if (!id || busy.value) return
  busy.value = true
  try {
    const updated = await window.api.invoices.uncancel(id)
    emit('updated', updated as unknown as Record<string, unknown>)
    showSuccess('Storno aufgehoben.')
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Storno konnte nicht aufgehoben werden.')
  } finally {
    busy.value = false
  }
}

async function confirmPayment(payload: {
  date: string
  account: 'business' | 'private'
  notes: string | null
}): Promise<void> {
  const id = asInvoiceId()
  if (!id || busy.value) return
  busy.value = true
  try {
    const result = await window.api.invoices.markPaid(id, {
      date: payload.date,
      account: payload.account,
      notes: payload.notes ?? undefined
    })
    emit('updated', result.invoice as unknown as Record<string, unknown>)
    showPaymentDialog.value = false
    showSuccess('Zahlung erfasst.')
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Zahlung konnte nicht erfasst werden.')
  } finally {
    busy.value = false
  }
}

async function undoPayment(): Promise<void> {
  const id = asInvoiceId()
  if (!id || busy.value) return
  const confirmed = await dialog.confirm({
    title: 'Zahlung rückgängig machen',
    message: 'Die Rechnung wird wieder als offen markiert und die Zahlungsbuchung entfernt.',
    confirmText: 'Zahlung rückgängig machen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!confirmed) return

  busy.value = true
  try {
    const updated = await window.api.invoices.undoPayment(id)
    emit('updated', updated as unknown as Record<string, unknown>)
    showSuccess('Zahlung rückgängig gemacht.')
  } catch (error) {
    showError(
      error instanceof Error ? error.message : 'Zahlung konnte nicht rückgängig gemacht werden.'
    )
  } finally {
    busy.value = false
  }
}

async function deleteInvoice(): Promise<void> {
  const id = asInvoiceId()
  if (!id || !props.invoice) return

  if (!canDelete.value) {
    showError(
      'Nur Entwurf- oder stornierte Rechnungen können gelöscht werden. Bitte storniere die Rechnung zuerst.'
    )
    return
  }

  const shouldDelete = await dialog.confirm({
    title: 'Rechnung löschen',
    message: `Möchtest du die Rechnung ${(props.invoice.number as string) || ''} wirklich löschen?`,
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!shouldDelete) return

  try {
    await window.api.invoices.softDelete(id)
    showSuccess('Rechnung gelöscht.')
    emit('deleted', id)
    emit('close')
  } catch (error) {
    showError(`Löschen fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  }
}

async function updateProject(value: string): Promise<void> {
  const id = asInvoiceId()
  if (!id || projectSaving.value) return

  projectSaving.value = true
  try {
    const updated = await window.api.invoices.update(id, {
      project_id: value === '__none__' ? null : value
    })
    emit('updated', updated as unknown as Record<string, unknown>)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Projekt konnte nicht gespeichert werden.')
  } finally {
    projectSaving.value = false
  }
}

// InvoiceDocumentActions needs a real (typed) Invoice, not the widened table-row record this
// panel receives — narrow just the fields it actually reads.
const invoiceForDocuments = computed<Invoice | null>(() => {
  if (!props.invoice?.id) return null
  return props.invoice as unknown as Invoice
})
</script>

<template>
  <RecordDetail
    v-if="invoice"
    :title="title"
    :eyebrow="isImported ? 'Importierte Rechnung' : 'Pioneer-Rechnung'"
    :show-back="showBack"
    @back="emit('close')"
  >
    <template #actions>
      <Button
        v-if="effectiveStatus === 'draft'"
        variant="secondary"
        size="sm"
        :disabled="busy"
        @click="markSent"
      >
        Als versendet markieren
      </Button>
      <Button
        v-if="effectiveStatus === 'sent' || effectiveStatus === 'overdue'"
        variant="primary"
        size="sm"
        :disabled="busy"
        @click="showPaymentDialog = true"
      >
        Zahlung erfassen
      </Button>
      <Button
        v-if="effectiveStatus === 'paid'"
        variant="secondary"
        size="sm"
        :disabled="busy"
        @click="undoPayment"
      >
        Zahlung rückgängig machen
      </Button>
      <Button
        v-if="
          effectiveStatus === 'draft' || effectiveStatus === 'sent' || effectiveStatus === 'overdue'
        "
        variant="ghost"
        size="sm"
        :disabled="busy"
        @click="cancelInvoice"
      >
        Stornieren
      </Button>
      <Button
        v-if="effectiveStatus === 'cancelled'"
        variant="secondary"
        size="sm"
        :disabled="busy"
        @click="uncancelInvoice"
      >
        Storno aufheben
      </Button>
      <Button v-if="canEdit" variant="ghost" size="sm" @click="openEdit">Bearbeiten</Button>
      <Button v-if="canDelete" variant="ghost" size="sm" @click="deleteInvoice">Löschen</Button>
    </template>

    <div class="space-y-5">
      <div class="flex flex-wrap items-center gap-3">
        <span class="text-title font-semibold tabular-nums text-ink">{{
          formatCurrency(invoice.total as number)
        }}</span>
        <StatusPill :variant="invoiceStatusVariant[displayStatus] ?? 'neutral'">
          {{ invoiceStatusLabel[displayStatus] ?? displayStatus }}
        </StatusPill>
        <span v-if="isImported" class="text-label text-ink-3">Importierte PDF</span>
        <span class="ml-auto text-label text-ink-3 tabular-nums">{{
          formatDate(invoice.date as string)
        }}</span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <InlineSelect
          :model-value="selectedProject"
          :options="projectOptions"
          align="start"
          :disabled="projectSaving"
          @update:model-value="updateProject"
        />
      </div>

      <div class="border-t border-line-subtle" />

      <InvoiceDetailAddon :invoice="invoice" />

      <div class="border-t border-line-subtle" />

      <InvoiceDocumentActions v-if="invoiceForDocuments" :invoice="invoiceForDocuments" />
    </div>

    <PaymentDialog
      v-if="showPaymentDialog"
      :invoice="invoice"
      :saving="busy"
      @close="showPaymentDialog = false"
      @save="confirmPayment"
    />
  </RecordDetail>
</template>

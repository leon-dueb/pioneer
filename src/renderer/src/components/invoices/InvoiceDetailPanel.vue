<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import EntityDetailBase from '../ui/EntityDetailBase.vue'
import DetailPdfPreview from '../ui/DetailPdfPreview.vue'
import InvoiceDetailAddon from './InvoiceDetailAddon.vue'
import InlineSelect, { type InlineSelectOption } from '../ui/InlineSelect.vue'
import InvoiceStatusInlineSelect from './InvoiceStatusInlineSelect.vue'
import { formatCurrency, formatDate, invoiceStatusLabel, invoiceStatusVariant } from '../../lib/formatters'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import type { AccountType, Project } from '../../../../shared/types'

const props = defineProps<{
  invoice: Record<string, unknown> | null
  projects?: Project[]
  paymentAccountName?: string | null
  paymentAccountType?: AccountType | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'deleted', id: number): void
  (e: 'updated', row: Record<string, unknown>): void
}>()

const router = useRouter()
const dialog = useDialog()
const { showError, showSuccess } = useFeedback()

const previewDataUrl = ref<string | null>(null)
const previewLoading = ref(false)
const generatedPdfPath = ref<string | null>(null)
const projectSaving = ref(false)

const title = computed(() => {
  if (!props.invoice) return ''
  const description = (props.invoice.description as string | null) || ''
  if (description.trim()) return description
  return (props.invoice.number as string) || `Rechnung #${props.invoice.id as number}`
})

const hasInvoice = computed(() => !!props.invoice?.id)

const isOverdue = computed(() => {
  if (!props.invoice) return false
  const dueDate = props.invoice.due_date as string | null
  if (props.invoice.status !== 'sent' || !dueDate) return false
  return new Date(dueDate) < new Date()
})

const statusKey = computed(() => {
  if (!props.invoice) return 'draft'
  return isOverdue.value ? 'overdue' : (props.invoice.status as string)
})

const projectOptions = computed<InlineSelectOption[]>(() => [
  { value: '__none__', label: 'Kein Projekt', variant: 'neutral' },
  ...(props.projects ?? []).map((entry) => ({ value: entry.id, label: entry.name, variant: 'neutral' as const })),
])

const selectedProject = computed(() => (props.invoice?.project_id as string | null) ?? '__none__')

const canOpenPdf = computed(() => hasInvoice.value)

async function openPdfAttachment() {
  if (!props.invoice?.id) return
  try {
    const invoiceId = props.invoice.id as number
    const explicitPdfPath = props.invoice.pdf_path as string | null
    if (explicitPdfPath) {
      await window.api.invoices.openPdf(explicitPdfPath)
      return
    }

    let relativePath = generatedPdfPath.value
    if (!relativePath) {
      const generated = await window.api.invoices.generatePdf(invoiceId)
      relativePath = generated.pdf_path
      generatedPdfPath.value = relativePath
    }

    await window.api.invoices.openPdf(relativePath)
  } catch {
    showError('PDF konnte nicht geöffnet werden.')
  }
}

function openEdit() {
  if (!props.invoice?.id) return
  router.push(`/invoices/${props.invoice.id as number}/edit`)
  emit('close')
}

async function deleteInvoice() {
  if (!props.invoice?.id) return
  const invoice = props.invoice

  if (invoice.status !== 'draft' && invoice.status !== 'cancelled') {
    showError('Nur Entwurf- oder stornierte Rechnungen können gelöscht werden. Bitte storniere die Rechnung zuerst.')
    return
  }

  const shouldDelete = await dialog.confirm({
    title: 'Rechnung löschen',
    message: `Möchtest du die Rechnung ${invoice.number || ''} wirklich löschen?`,
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })

  if (!shouldDelete) return

  try {
    const invoiceId = props.invoice.id as number
    await window.api.invoices.softDelete(invoiceId)
    showSuccess('Rechnung gelöscht.')
    emit('deleted', invoiceId)
    emit('close')
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Löschen fehlgeschlagen.'
    showError(`Löschen fehlgeschlagen: ${message}`)
  }
}

async function updateProject(value: string) {
  if (!props.invoice?.id || projectSaving.value) return

  projectSaving.value = true
  try {
    const updated = await window.api.invoices.update(props.invoice.id as number, {
      project_id: value === '__none__' ? null : value,
    })
    emit('updated', updated as unknown as Record<string, unknown>)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Projekt konnte nicht gespeichert werden.')
  } finally {
    projectSaving.value = false
  }
}

watch(
  () => props.invoice?.id,
  async (invoiceId) => {
    previewDataUrl.value = null
    generatedPdfPath.value = null

    if (!invoiceId) return

    previewLoading.value = true
    try {
      const preview = await window.api.invoices.getPdfPreview(invoiceId as number)
      generatedPdfPath.value = preview.pdf_path
      previewDataUrl.value = preview.dataUrl
    } catch {
      // Preview may not exist until first generation.
    } finally {
      previewLoading.value = false
    }
  },
  { immediate: true }
)
</script>

<template>
  <EntityDetailBase
    v-if="invoice"
    :title="title"
    :amount-label="formatCurrency(invoice.total as number)"
    :date-label="formatDate(invoice.date as string)"
    :status-label="invoiceStatusLabel[statusKey] ?? statusKey"
    :status-variant="invoiceStatusVariant[statusKey] ?? 'neutral'"
    direction="in"
    :category-tag="null"
    :project-tag="(invoice._projectName as string | null)"
    :account-type="null"
    :attachment-disabled="!canOpenPdf"
    @open-attachment="openPdfAttachment"
    @edit="openEdit"
    @delete="deleteInvoice"
  >
    <template #meta>
      <div class="flex flex-wrap items-center gap-2">
        <InvoiceStatusInlineSelect
          :invoice="invoice"
          :payment-account-name="paymentAccountName"
          :payment-account-type="paymentAccountType"
          align="end"
          @updated="emit('updated', $event)"
        />
        <InlineSelect
          :model-value="selectedProject"
          :options="projectOptions"
          align="end"
          :disabled="projectSaving"
          @update:model-value="updateProject"
        />
      </div>
    </template>

    <template #addon>
      <InvoiceDetailAddon :invoice="invoice" />
    </template>

    <template #pdf>
      <DetailPdfPreview
        :loading="previewLoading"
        :data-url="previewDataUrl"
        :can-open="canOpenPdf"
        @open="openPdfAttachment"
      />
    </template>
  </EntityDetailBase>
</template>

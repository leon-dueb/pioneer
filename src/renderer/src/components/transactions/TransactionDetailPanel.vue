<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import EntityDetailBase from '../ui/EntityDetailBase.vue'
import DetailPdfPreview from '../ui/DetailPdfPreview.vue'
import InvoiceDetailAddon from '../invoices/InvoiceDetailAddon.vue'
import InlineSelect, { type InlineSelectOption } from '../ui/InlineSelect.vue'
import Badge from '../ui/Badge.vue'
import PaymentStatusBadge from '../ui/PaymentStatusBadge.vue'
import { formatCurrency, formatDate, PAYMENT_STATUS_OPTIONS } from '../../lib/formatters'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import type { AccountType, Category, Invoice, PaymentStatus, Project, Transaction } from '../../../../shared/types'

const props = defineProps<{
  transaction: Record<string, unknown>
  editRouteBase?: 'expenses' | 'transactions'
  categories?: Category[]
  projects?: Project[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'deleted', id: number): void
  (e: 'edit', row: Record<string, unknown>): void
  (e: 'updated', row: Record<string, unknown>): void
}>()

const router = useRouter()
const dialog = useDialog()
const { showSuccess, showError } = useFeedback()

const linkedInvoice = ref<Invoice | null>(null)
const linkedInvoicePdfPath = ref<string | null>(null)
const previewDataUrl = ref<string | null>(null)
const previewLoading = ref(false)
const pendingFields = ref<Record<string, boolean>>({})
const localTransaction = ref<Transaction>(props.transaction as unknown as Transaction)
const amountDraft = ref(String(Number(localTransaction.value.amount ?? 0)))

const type = computed(() => localTransaction.value.type as string)
const amount = computed(() => Number(localTransaction.value.amount ?? 0))
const dateLabel = computed(() => formatDate(localTransaction.value.date as string))
const hasAttachment = computed(() => !!localTransaction.value.file_path || !!localTransaction.value.invoice_id)
const canInlineEdit = computed(() => true)
const canEditStatus = computed(() => type.value === 'expense' || type.value === 'capital_expenditure')

const title = computed(() => {
  const description = (localTransaction.value.description as string | null) || ''
  if (description.trim()) return description
  if (linkedInvoice.value?.description) return linkedInvoice.value.description
  if (linkedInvoice.value?.number) return linkedInvoice.value.number
  return 'Buchung'
})

const direction = computed<'in' | 'out' | 'neutral'>(() => {
  if (type.value === 'income') return 'in'
  if (type.value === 'expense' || type.value === 'capital_expenditure') return 'out'
  return 'neutral'
})

const statusKey = computed(() => {
  const raw = localTransaction.value.payment_status as string | null
  return raw || 'paid'
})

const statusLabel = computed(() => {
  if (type.value === 'income') return 'Einnahme'
  if (type.value === 'private_einlage' || type.value === 'private_entnahme') return 'Privat'
  if (statusKey.value === 'to_pay') return 'Zu bezahlen'
  if (statusKey.value === 'overdue') return 'Überfällig'
  if (statusKey.value === 'open') return 'Offen'
  return 'Bezahlt'
})

const statusVariant = computed<'success' | 'warning' | 'danger' | 'neutral'>(() => {
  if (type.value === 'income') return 'success'
  if (type.value === 'private_einlage' || type.value === 'private_entnahme') return 'neutral'
  if (statusKey.value === 'to_pay') return 'warning'
  if (statusKey.value === 'overdue') return 'danger'
  if (statusKey.value === 'open') return 'neutral'
  return 'success'
})

const projectTag = computed(
  () =>
    ((localTransaction.value as Record<string, unknown>)._projectName as string | null) ||
    (localTransaction.value.project_id as string | null) ||
    null
)

const statusOptions = computed<InlineSelectOption[]>(() => PAYMENT_STATUS_OPTIONS)

const categoryOptions = computed<InlineSelectOption[]>(() => [
  { value: '__none__', label: 'Keine Kategorie', variant: 'neutral' },
  ...(props.categories ?? []).map((entry) => ({ value: entry.name, label: entry.name, variant: 'neutral' as const })),
])

const projectOptions = computed<InlineSelectOption[]>(() => [
  { value: '__none__', label: 'Kein Projekt', variant: 'neutral' },
  ...(props.projects ?? []).map((entry) => ({ value: entry.id, label: entry.name, variant: 'neutral' as const })),
])

const selectedCategory = computed(() => localTransaction.value.category_name ?? '__none__')
const selectedProject = computed(() => localTransaction.value.project_id ?? '__none__')

function setPending(field: string, pending: boolean) {
  pendingFields.value = {
    ...pendingFields.value,
    [field]: pending,
  }
}

function isPending(field: string) {
  return !!pendingFields.value[field]
}

async function patchTransaction(patch: Partial<Transaction>, field: string, successMessage?: string) {
  const id = Number(localTransaction.value.id)
  if (!id) return

  setPending(field, true)
  try {
    const updated = await window.api.transactions.update(id, patch)
    localTransaction.value = updated
    amountDraft.value = String(Number(updated.amount ?? 0))
    emit('updated', updated as unknown as Record<string, unknown>)
    if (successMessage) showSuccess(successMessage)
  } catch {
    showError('Speichern fehlgeschlagen.')
  } finally {
    setPending(field, false)
  }
}

async function saveAmount() {
  const nextAmount = Number(amountDraft.value)
  if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
    showError('Bitte einen gültigen Betrag > 0 eingeben.')
    return
  }
  if (Math.abs(nextAmount - Number(localTransaction.value.amount ?? 0)) < 0.0001) {
    return
  }
  await patchTransaction({ amount: nextAmount }, 'amount', 'Betrag aktualisiert.')
}

/** Mirrors PaymentDialog.vue's own defaulting chain: default-of-type, else first-of-type, else a
 * hardcoded fallback. Used only for this lightweight status pill, which stays a one-click action
 * rather than opening a payment-capture form. */
async function resolveDefaultBusinessAccount(): Promise<AccountType> {
  try {
    const settings = await window.api.settings.get()
    const accounts = settings.accounts ?? []
    const resolved =
      accounts.find((account) => account.type === 'business' && account.is_default) ||
      accounts.find((account) => account.type === 'business') ||
      accounts[0]
    return resolved?.type ?? 'business'
  } catch {
    return 'business'
  }
}

async function updateStatus(value: string) {
  const id = Number(localTransaction.value.id)
  if (!id) return
  const currentStatus = localTransaction.value.payment_status as string | null

  setPending('payment_status', true)
  try {
    let updated: Transaction
    if (value === 'paid') {
      if (currentStatus === 'paid') return
      const account = await resolveDefaultBusinessAccount()
      updated = await window.api.transactions.recordPayment(id, {
        date: new Date().toISOString().slice(0, 10),
        account,
      })
    } else if (currentStatus === 'paid') {
      updated = await window.api.transactions.undoPayment(id)
    } else {
      updated = await window.api.transactions.update(id, { payment_status: value as PaymentStatus })
    }
    localTransaction.value = updated
    amountDraft.value = String(Number(updated.amount ?? 0))
    emit('updated', updated as unknown as Record<string, unknown>)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Speichern fehlgeschlagen.')
  } finally {
    setPending('payment_status', false)
  }
}

async function updateCategory(value: string) {
  await patchTransaction({ category_name: value === '__none__' ? null : value }, 'category_name')
}

async function updateProject(value: string) {
  await patchTransaction({ project_id: value === '__none__' ? null : value }, 'project_id')
}

function openEdit() {
  const base = props.editRouteBase ?? 'transactions'
  if (base === 'expenses') {
    router.push(`/expenses/${localTransaction.value.id as number}/edit`)
    emit('close')
    return
  }
  emit('edit', localTransaction.value as unknown as Record<string, unknown>)
}

async function openAttachment() {
  try {
    if (localTransaction.value.file_path) {
      await window.api.transactions.openReceipt(localTransaction.value.file_path as string)
      return
    }

    const invoiceId = localTransaction.value.invoice_id as number | null
    if (!invoiceId) return

    let relativePath = linkedInvoicePdfPath.value
    if (!relativePath) {
      const generated = await window.api.invoices.generatePdf(invoiceId)
      relativePath = generated.pdf_path
      linkedInvoicePdfPath.value = generated.pdf_path
    }

    await window.api.invoices.openPdf(relativePath)
  } catch {
    showError('Anhang konnte nicht geöffnet werden.')
  }
}

async function deleteTransaction() {
  const id = localTransaction.value.id as number
  if (!id) return

  const shouldDelete = await dialog.confirm({
    title: 'Buchung löschen',
    message: 'Möchtest du diese Buchung wirklich löschen?',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })

  if (!shouldDelete) return

  try {
    await window.api.transactions.softDelete(id)
    showSuccess('Buchung gelöscht.')
    emit('deleted', id)
    emit('close')
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Löschen fehlgeschlagen.'
    showError(`Löschen fehlgeschlagen: ${message}`)
  }
}

watch(
  () => props.transaction,
  (nextValue) => {
    localTransaction.value = nextValue as unknown as Transaction
    amountDraft.value = String(Number(localTransaction.value.amount ?? 0))
  },
  { immediate: true }
)

watch(
  () => [props.transaction.file_path, props.transaction.invoice_id],
  async ([filePath, invoiceId]) => {
    linkedInvoice.value = null
    linkedInvoicePdfPath.value = null
    previewDataUrl.value = null

    if (!filePath && !invoiceId) return

    previewLoading.value = true
    try {
      if (filePath) {
        const result = await window.api.transactions.getReceiptPreview(filePath as string)
        previewDataUrl.value = result.dataUrl
        return
      }

      const numericInvoiceId = Number(invoiceId)
      if (!Number.isNaN(numericInvoiceId) && numericInvoiceId > 0) {
        linkedInvoice.value = await window.api.invoices.get(numericInvoiceId)
        try {
          const pdfPreview = await window.api.invoices.getPdfPreview(numericInvoiceId)
          linkedInvoicePdfPath.value = pdfPreview.pdf_path
          previewDataUrl.value = pdfPreview.dataUrl
        } catch {
          // Missing PDF is okay; open action can generate one on demand.
        }
      }
    } catch {
      // Silent fallback to empty preview.
    } finally {
      previewLoading.value = false
    }
  },
  { immediate: true }
)
</script>

<template>
  <EntityDetailBase
    :title="title"
    :amount-label="formatCurrency(amount)"
    :date-label="dateLabel"
    :status-label="statusLabel"
    :status-variant="statusVariant"
    :direction="direction"
    :category-tag="(localTransaction.category_name as string | null)"
    :project-tag="projectTag"
    :account-type="(localTransaction.account_type as 'business' | 'private' | null)"
    :attachment-disabled="!hasAttachment"
    @open-attachment="openAttachment"
    @edit="openEdit"
    @delete="deleteTransaction"
  >
    <template #amount>
      <div class="flex items-center gap-2">
        <input
          v-if="canInlineEdit"
          v-model="amountDraft"
          type="number"
          min="0.01"
          step="0.01"
          class="h-11 w-44 rounded-md border border-border-subtle bg-bg-elevated px-3 text-2xl font-bold tabular-nums text-text-primary"
          :disabled="isPending('amount')"
          @blur="saveAmount"
          @keydown.enter.prevent="saveAmount"
        >
        <span v-else class="text-3xl font-bold tabular-nums text-text-primary leading-tight">{{ formatCurrency(amount) }}</span>
      </div>
    </template>

    <template #meta>
      <div class="flex flex-wrap items-center gap-2">
        <InlineSelect
          v-if="canEditStatus"
          :model-value="statusKey"
          :options="statusOptions"
          align="end"
          :disabled="isPending('payment_status')"
          @update:model-value="updateStatus"
        />
        <PaymentStatusBadge
          v-else
          :payment-status="(localTransaction.payment_status as string | null)"
          :transaction-type="(localTransaction.type as string)"
        />

        <InlineSelect
          v-if="canInlineEdit"
          :model-value="selectedCategory"
          :options="categoryOptions"
          align="end"
          :disabled="isPending('category_name')"
          @update:model-value="updateCategory"
        />
        <Badge v-else-if="localTransaction.category_name" variant="neutral">{{ localTransaction.category_name }}</Badge>

        <InlineSelect
          v-if="canInlineEdit"
          :model-value="selectedProject"
          :options="projectOptions"
          align="end"
          :disabled="isPending('project_id')"
          @update:model-value="updateProject"
        />
        <Badge v-else-if="projectTag" variant="neutral">{{ projectTag }}</Badge>

        <Badge v-if="localTransaction.account_type" variant="neutral">
          {{ localTransaction.account_type === 'private' ? 'Privat bezahlt' : 'Geschäftlich bezahlt' }}
        </Badge>
      </div>
    </template>

    <template #addon>
      <InvoiceDetailAddon v-if="linkedInvoice" :invoice="linkedInvoice as unknown as Record<string, unknown>" />
    </template>

    <template #pdf>
      <DetailPdfPreview
        :loading="previewLoading"
        :data-url="previewDataUrl"
        :can-open="hasAttachment"
        @open="openAttachment"
      />
    </template>
  </EntityDetailBase>
</template>

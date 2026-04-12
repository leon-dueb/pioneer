<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  PhPaperclip,
  PhArrowCircleUp,
  PhArrowCircleDown,
  PhArrowsLeftRight,
} from '@phosphor-icons/vue'
import Badge from '../ui/Badge.vue'
import Button from '../ui/button/Button.vue'
import { formatCurrency, formatDate, transactionTypeLabel, transactionTypeColor } from '../../lib/formatters'
import { useFeedback } from '../../composables/useFeedback'

const props = defineProps<{
  transaction: Record<string, unknown>
  // Which edit route prefix: 'expenses' or 'transactions'
  editRouteBase?: 'expenses' | 'transactions'
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'deleted'): void
  (e: 'edit', row: Record<string, unknown>): void
}>()

const router = useRouter()
const { showSuccess, showError } = useFeedback()

const type = computed(() => props.transaction.type as string)
const amount = computed(() => props.transaction.amount as number)
const isIncome = computed(() => type.value === 'income')
const isExpense = computed(() => ['expense', 'capital_expenditure'].includes(type.value))
const businessUse = computed(() => props.transaction.business_use_percent as number)
const effectiveAmount = computed(() => (amount.value * businessUse.value) / 100)

const typeIcon = computed(() => {
  if (isIncome.value) return PhArrowCircleUp
  if (isExpense.value) return PhArrowCircleDown
  if (type.value === 'capital_expenditure') return PhArrowCircleDown
  return PhArrowsLeftRight
})

const paymentStatusLabel: Record<string, string> = {
  paid: 'Bezahlt', to_pay: 'Zu bezahlen', overdue: 'Überfällig',
}
const paymentStatusVariant: Record<string, 'success' | 'warning' | 'danger'> = {
  paid: 'success', to_pay: 'warning', overdue: 'danger',
}
const transactionTypeStyleMap: Record<string, { labelClass: string; colorClass: string }> = {
  income: { labelClass: 'text-success', colorClass: 'text-success' },
  expense: { labelClass: 'text-danger', colorClass: 'text-danger' },
  capital_expenditure: { labelClass: 'text-warning', colorClass: 'text-warning' },
  transfer: { labelClass: 'text-info', colorClass: 'text-info' },
}

function openEdit() {
  const base = props.editRouteBase ?? 'transactions'
  if (base === 'expenses') {
    router.push(`/expenses/${props.transaction.id as number}/edit`)
    emit('close')
  } else {
    emit('edit', props.transaction)
    emit('close')
  }
}

async function openReceipt() {
  try {
    await window.api.transactions.openReceipt(props.transaction.file_path as string)
  } catch (e) {
    showError('Beleg konnte nicht geöffnet werden.')
  }
}

const previewDataUrl = ref<string | null>(null)
const previewBlobUrl = ref<string | null>(null)
const previewLoading = ref(false)

watch(
  () => props.transaction.file_path,
  async (filePath) => {
    previewDataUrl.value = null
    if (!filePath) return
    previewLoading.value = true
    try {
      const result = await window.api.transactions.getReceiptPreview(filePath as string)
      previewDataUrl.value = result.dataUrl
    } catch {
      // preview unavailable — silent
    } finally {
      previewLoading.value = false
    }
  },
  { immediate: true }
)

watch(previewDataUrl, (dataUrl) => {
  if (previewBlobUrl.value) {
    URL.revokeObjectURL(previewBlobUrl.value)
    previewBlobUrl.value = null
  }
  if (dataUrl?.startsWith('data:application/pdf')) {
    const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0))
    previewBlobUrl.value = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  }
})

onUnmounted(() => {
  if (previewBlobUrl.value) URL.revokeObjectURL(previewBlobUrl.value)
})

let confirmingDelete = false
async function deleteTransaction() {
  if (!confirmingDelete) {
    confirmingDelete = true
    setTimeout(() => { confirmingDelete = false }, 3000)
    showError('Nochmals klicken zum Bestätigen')
    return
  }
  try {
    await window.api.transactions.softDelete(props.transaction.id as number)
    showSuccess('Buchung gelöscht.')
    emit('deleted')
    emit('close')
  } catch (e) {
    showError('Fehler beim Löschen.')
  }
}
</script>

<template>
  <div class="p-6 space-y-6">

    <!-- Amount + Type header -->
    <div class="flex items-start justify-between gap-4">
      <div>
        <div class="flex items-center gap-2 mb-1">
          <component :is="typeIcon" :size="20" class="text-text-muted" />
          <span class="text-3xl font-bold tabular-nums text-text-primary">
            {{ formatCurrency(amount) }}
          </span>
        </div>
        <div class="flex items-center gap-2 mt-2">
          <Badge :variant="transactionTypeColor[type] ?? 'neutral'">
            {{ transactionTypeLabel[type] ?? type }}
          </Badge>
          <span class="text-sm text-text-muted">{{ formatDate(transaction.date as string) }}</span>
        </div>
      </div>
      <div v-if="transaction.payment_status && isExpense" class="shrink-0">
        <Badge :variant="paymentStatusVariant[(transaction.payment_status as string)] ?? 'neutral'">
          {{ paymentStatusLabel[transaction.payment_status as string] ?? '—' }}
        </Badge>
      </div>
    </div>

    <!-- Description + Notes -->
    <div v-if="transaction.description || transaction.notes" class="space-y-1">
      <p v-if="transaction.description" class="text-sm font-medium text-text-primary">
        {{ transaction.description as string }}
      </p>
      <p v-if="transaction.notes" class="text-sm text-text-secondary leading-relaxed">
        {{ transaction.notes as string }}
      </p>
    </div>

    <!-- Details grid -->
    <div class="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
      <div v-if="transaction.category_name">
        <div class="text-xs font-medium text-text-muted uppercase tracking-wide mb-1">Kategorie</div>
        <div class="text-text-primary">{{ transaction.category_name as string }}</div>
      </div>
      <div v-if="transaction.account_name">
        <div class="text-xs font-medium text-text-muted uppercase tracking-wide mb-1">Konto</div>
        <div class="flex items-center gap-1.5">
          <span class="text-text-primary">{{ transaction.account_name as string }}</span>
          <Badge v-if="transaction.account_type === 'private'" variant="neutral" class="text-xs">Privat</Badge>
        </div>
      </div>
      <div v-if="transaction._projectName || transaction.project_id">
        <div class="text-xs font-medium text-text-muted uppercase tracking-wide mb-1">Projekt</div>
        <div class="text-text-primary">{{ (transaction._projectName as string) || (transaction.project_id as string) }}</div>
      </div>
      <div v-if="businessUse < 100">
        <div class="text-xs font-medium text-text-muted uppercase tracking-wide mb-1">Geschäftsanteil</div>
        <div class="text-text-primary">
          {{ businessUse }}% — effektiv {{ formatCurrency(effectiveAmount) }}
        </div>
      </div>
    </div>

    <!-- Receipt -->
    <div v-if="transaction.file_path" class="flex items-center gap-3 p-3 bg-bg-surface rounded-lg border border-border-subtle">
      <PhPaperclip :size="16" class="text-text-muted shrink-0" />
      <span class="text-sm text-text-secondary flex-1 truncate">
        {{ (transaction.file_path as string).split('/').pop() }}
      </span>
      <button
        type="button"
        class="text-xs font-medium text-accent hover:text-accent-hover transition-colors shrink-0"
        @click="openReceipt"
      >
        Öffnen
      </button>
    </div>

    <!-- Receipt preview -->
    <div v-if="previewLoading" class="flex items-center justify-center h-24 rounded-lg border border-border-subtle bg-bg-surface">
      <span class="text-sm text-text-muted animate-pulse">Lade Vorschau…</span>
    </div>
    <div v-else-if="previewDataUrl" class="rounded-lg overflow-hidden border border-border-subtle">
      <img
        v-if="!previewDataUrl.startsWith('data:application/pdf')"
        :src="previewDataUrl"
        class="w-full object-contain bg-white"
        style="aspect-ratio: 210/297"
        alt="Beleg-Vorschau"
      />
      <iframe
        v-else-if="previewBlobUrl"
        :src="previewBlobUrl"
        class="w-full border-0"
        style="aspect-ratio: 210/297"
      />
    </div>

    <!-- Footer actions -->
    <div class="flex items-center gap-2 pt-2 border-t border-border-subtle">
      <Button variant="secondary" class="flex-1" @click="openEdit">Bearbeiten</Button>
      <Button variant="ghost" class="text-danger hover:bg-danger-bg" @click="deleteTransaction">
        Löschen
      </Button>
    </div>

  </div>
</template>

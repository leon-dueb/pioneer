<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { PhFilePdf } from '@phosphor-icons/vue'
import Badge from '../ui/Badge.vue'
import Button from '../ui/button/Button.vue'
import { formatCurrency, formatDate, invoiceStatusLabel, invoiceStatusVariant } from '../../lib/formatters'
import { useFeedback } from '../../composables/useFeedback'
import type { InvoiceItem } from '../../../../shared/types'

const props = defineProps<{
  invoice: Record<string, unknown> | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const router = useRouter()
const { showError } = useFeedback()

const items = ref<InvoiceItem[]>([])
const loadingItems = ref(false)

watch(() => props.invoice, async (inv) => {
  if (!inv) { items.value = []; return }
  loadingItems.value = true
  try {
    items.value = await window.api.invoiceItems.list(inv.id as number)
  } catch {
    items.value = []
  } finally {
    loadingItems.value = false
  }
}, { immediate: true })

const isOverdue = (inv: Record<string, unknown>) => {
  const dueDate = inv.due_date as string | null
  return inv.status === 'sent' && dueDate && new Date(dueDate) < new Date()
}

function displayStatus(inv: Record<string, unknown>) {
  if (isOverdue(inv)) return 'overdue'
  return inv.status as string
}

async function openPdf() {
  if (!props.invoice?.pdf_path) return
  try {
    await window.api.invoices.openPdf(props.invoice.pdf_path as string)
  } catch {
    showError('PDF konnte nicht geöffnet werden.')
  }
}

function openEdit() {
  router.push(`/invoices/${props.invoice?.id as number}/edit`)
  emit('close')
}
</script>

<template>
  <div v-if="invoice" class="p-6 space-y-6">

    <!-- Header -->
    <div>
      <div class="flex items-center gap-3 mb-2">
        <span class="ui-section-title text-text-primary">{{ invoice.number as string }}</span>
        <Badge :variant="(invoiceStatusVariant[displayStatus(invoice)] ?? 'neutral') as any">
          {{ invoiceStatusLabel[displayStatus(invoice)] ?? displayStatus(invoice) }}
        </Badge>
      </div>
      <div class="text-sm text-text-secondary">
        {{ invoice._customerName as string ?? `Kunde #${invoice.customer_id}` }}
        <span v-if="invoice._projectName" class="ml-2">
          · <span class="text-text-muted">{{ invoice._projectName as string }}</span>
        </span>
      </div>
    </div>

    <!-- Dates -->
    <div class="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
      <div>
        <div class="ui-label text-xs text-text-muted uppercase tracking-wide mb-1.5">Datum</div>
        <div class="text-text-primary">{{ formatDate(invoice.date as string) }}</div>
      </div>
      <div v-if="invoice.due_date">
        <div class="ui-label text-xs text-text-muted uppercase tracking-wide mb-1.5">Fällig am</div>
        <div :class="isOverdue(invoice) ? 'text-danger font-medium' : 'text-text-primary'">
          {{ formatDate(invoice.due_date as string) }}
        </div>
      </div>
    </div>

    <!-- Items -->
    <div>
      <div class="ui-label text-xs text-text-muted uppercase tracking-wide mb-3">Positionen</div>
      <div v-if="loadingItems" class="space-y-2">
        <div v-for="i in 3" :key="i" class="h-4 bg-bg-hover rounded animate-pulse" />
      </div>
      <table v-else class="w-full text-sm">
        <thead>
          <tr class="border-b border-border-subtle">
            <th class="text-left py-1.5 pr-3 text-xs font-medium text-text-muted font-normal">Beschreibung</th>
            <th class="text-right py-1.5 px-3 text-xs font-medium text-text-muted font-normal whitespace-nowrap">Menge</th>
            <th class="text-right py-1.5 pl-3 text-xs font-medium text-text-muted font-normal whitespace-nowrap">Preis</th>
            <th class="text-right py-1.5 pl-3 text-xs font-medium text-text-muted font-normal whitespace-nowrap">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.id" class="border-b border-border-subtle last:border-0">
            <td class="py-2.5 pr-3 text-text-primary">{{ item.description }}</td>
            <td class="py-2.5 px-3 text-right text-text-secondary tabular-nums whitespace-nowrap">
              {{ item.quantity }}<span v-if="item.unit" class="ml-1 text-text-muted">{{ item.unit }}</span>
            </td>
            <td class="py-2.5 pl-3 text-right text-text-secondary tabular-nums whitespace-nowrap">
              {{ formatCurrency(item.unit_price) }}
            </td>
            <td class="py-2.5 pl-3 text-right font-medium tabular-nums whitespace-nowrap">
              {{ formatCurrency(item.quantity * item.unit_price) }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colspan="3" class="pt-3 pr-3 text-sm font-semibold text-text-secondary text-right">Total</td>
            <td class="pt-3 pl-3 text-right text-base font-bold text-text-primary tabular-nums whitespace-nowrap">
              {{ formatCurrency(invoice.total as number) }}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>

    <!-- Notes -->
    <div v-if="invoice.notes" class="text-sm text-text-secondary leading-relaxed p-3.5 bg-bg-surface ui-card rounded-lg border border-border-subtle">
      {{ invoice.notes as string }}
    </div>

    <!-- Footer actions -->
    <div class="flex items-center gap-2 pt-2 border-t border-border-subtle">
      <Button variant="secondary" class="flex-1" @click="openEdit">Bearbeiten</Button>
      <Button v-if="invoice.pdf_path" variant="ghost" @click="openPdf">
        <PhFilePdf :size="16" />
        PDF
      </Button>
    </div>

  </div>
</template>

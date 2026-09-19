<script setup lang="ts">
// Task 9 (Pioneer refinement): status is now a read-only badge everywhere in the list — the old
// InvoiceStatusInlineSelect dropdown (which bundled "paid" in with a plain status picker) has been
// replaced by explicit state-appropriate action buttons in InvoiceDetailPanel.vue. Imported vs.
// generated source is a small secondary label here, not separate navigation/tabs.
import { computed } from 'vue'
import { PhTrayArrowDown, PhSuitcase } from '@phosphor-icons/vue'
import Badge from '../ui/Badge.vue'
import {
  formatCurrency,
  formatDate,
  invoiceStatusLabel,
  invoiceStatusVariant
} from '../../lib/formatters'

const props = defineProps<{
  row: Record<string, unknown>
}>()

const effectiveStatus = computed(
  () => (props.row._effectiveStatus as string) || (props.row.status as string)
)
const isImported = computed(() => props.row.source === 'imported')
</script>

<template>
  <div class="flex items-center gap-3 w-full">
    <PhTrayArrowDown :size="18" class="text-text-muted shrink-0 self-center" />

    <div class="min-w-0 flex-1 flex items-start justify-between gap-4">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 min-w-0 flex-wrap">
          <span class="text-sm font-semibold text-text-primary truncate">
            {{ (row.description as string) || `Rechnung ${row.number as string}` }}
          </span>
          <span class="text-sm text-text-secondary truncate">
            {{ (row._customerName as string) || 'Unbekannter Kunde' }}
          </span>
        </div>
        <div class="flex items-center gap-2 mt-1 text-xs text-text-muted tabular-nums flex-wrap">
          <span>{{ formatDate(row.date as string) }}</span>
          <span>·</span>
          <span>{{ row.number as string }}</span>
          <span v-if="isImported" class="text-text-muted normal-case tracking-normal"
            >· Importierte PDF</span
          >
        </div>
      </div>

      <div class="min-w-0 text-right">
        <div class="flex items-center justify-end gap-2">
          <PhSuitcase :size="15" class="text-text-muted" />
          <span class="text-sm font-semibold tabular-nums text-text-primary">
            {{ formatCurrency(row.total as number) }}
          </span>
        </div>
        <div class="flex items-center justify-end gap-1.5 mt-2 flex-wrap">
          <Badge v-if="row._projectName" variant="neutral">{{ row._projectName as string }}</Badge>
          <Badge :variant="invoiceStatusVariant[effectiveStatus] ?? 'neutral'">
            {{ invoiceStatusLabel[effectiveStatus] ?? effectiveStatus }}
          </Badge>
        </div>
      </div>
    </div>
  </div>
</template>

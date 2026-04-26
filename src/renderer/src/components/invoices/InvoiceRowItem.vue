<script setup lang="ts">
import { computed } from 'vue'
import { PhTrayArrowDown, PhSuitcase } from '@phosphor-icons/vue'
import Badge from '../ui/Badge.vue'
import InvoiceStatusInlineSelect from './InvoiceStatusInlineSelect.vue'
import type { AccountType } from '../../../../shared/types'
import { formatCurrency, formatDate, invoiceStatusLabel, invoiceStatusVariant } from '../../lib/formatters'

const props = defineProps<{
  row: Record<string, unknown>
  statusEditable?: boolean
  paymentAccountName?: string | null
  paymentAccountType?: AccountType | null
}>()

const emit = defineEmits<{
  (e: 'updated', invoice: Record<string, unknown>): void
}>()

const effectiveStatus = computed(() => (props.row._effectiveStatus as string) || (props.row.status as string))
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
          <InvoiceStatusInlineSelect
            v-if="statusEditable"
            :invoice="row"
            :payment-account-name="paymentAccountName"
            :payment-account-type="paymentAccountType"
            align="end"
            @updated="emit('updated', $event)"
          />
          <Badge v-else :variant="invoiceStatusVariant[effectiveStatus] ?? 'neutral'">
            {{ invoiceStatusLabel[effectiveStatus] ?? effectiveStatus }}
          </Badge>
        </div>
      </div>
    </div>
  </div>
</template>

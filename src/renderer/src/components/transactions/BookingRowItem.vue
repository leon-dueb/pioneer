<script setup lang="ts">
import {
  PhTrayArrowDown,
  PhTrayArrowUp,
  PhUser,
  PhSuitcase,
} from '@phosphor-icons/vue'
import Badge from '../ui/Badge.vue'
import PaymentStatusBadge from '../ui/PaymentStatusBadge.vue'
import InlineSelect, { type InlineSelectOption } from '../ui/InlineSelect.vue'
import { formatCurrency, formatDate } from '../../lib/formatters'

const props = defineProps<{
  row: Record<string, unknown>
  statusEditable?: boolean
  statusLoading?: boolean
}>()

const emit = defineEmits<{
  (e: 'status-change', value: string): void
}>()

const statusOptions: InlineSelectOption[] = [
  { value: 'paid', label: 'Bezahlt', variant: 'success' },
  { value: 'open', label: 'Offen', variant: 'neutral' },
  { value: 'to_pay', label: 'Zu bezahlen', variant: 'warning' },
  { value: 'overdue', label: 'Ueberfaellig', variant: 'danger' },
]

const canEditStatus = () => {
  const type = (props.row.type as string) || ''
  return props.statusEditable && (type === 'expense' || type === 'capital_expenditure')
}

const currentStatus = () => ((props.row.payment_status as string | null) || 'paid')

const handleStatusChange = (value: string) => {
  emit('status-change', value)
}

const getDirectionIcon = (type: string) => {
  if (type === 'income') return PhTrayArrowDown
  if (type === 'expense' || type === 'capital_expenditure') return PhTrayArrowUp
  return PhTrayArrowDown
}

</script>

<template>
  <div class="flex items-center gap-3 w-full">
    <component :is="getDirectionIcon(row.type as string)" :size="18" class="text-text-muted shrink-0 self-center" />

    <div class="min-w-0 flex-1 flex items-start justify-between gap-4">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 min-w-0 flex-wrap">
          <span class="text-sm font-semibold text-text-primary truncate">
            {{ (row.description as string) || 'Ohne Beschreibung' }}
          </span>
        </div>
        <div class="text-xs text-text-muted tabular-nums mt-1">
          {{ formatDate(row.date as string) }}
        </div>
      </div>

      <div class="min-w-0 text-right">
        <div class="flex items-center justify-end gap-2">
          <component :is="row.account_type === 'private' ? PhUser : PhSuitcase" :size="15" class="text-text-muted" />
          <span class="text-sm font-semibold tabular-nums text-text-primary">
            {{ formatCurrency(row.amount as number) }}
          </span>
        </div>
        <div class="flex items-center justify-end gap-1.5 mt-2 flex-wrap">
          <Badge v-if="row.category_name" variant="neutral">{{ row.category_name as string }}</Badge>
          <Badge v-if="row._projectName" variant="neutral">{{ row._projectName as string }}</Badge>
          <InlineSelect
            v-if="canEditStatus()"
            :model-value="currentStatus()"
            :options="statusOptions"
            align="end"
            :disabled="statusLoading"
            @update:model-value="handleStatusChange"
          />
          <PaymentStatusBadge
            v-else
            :payment-status="(row.payment_status as string | null)"
            :transaction-type="(row.type as string)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

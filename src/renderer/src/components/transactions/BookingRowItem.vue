<script setup lang="ts">
import { PhTrayArrowDown, PhTrayArrowUp, PhUser, PhSuitcase } from '@phosphor-icons/vue'
import Badge from '../ui/Badge.vue'
import StatusPill from '../ui/StatusPill.vue'
import InlineSelect from '../ui/InlineSelect.vue'
import {
  formatCurrency,
  formatDate,
  paymentStatusPill,
  PAYMENT_STATUS_OPTIONS
} from '../../lib/formatters'
import { getPaymentDisplayStatus } from '../../lib/due-status'

const props = defineProps<{
  row: Record<string, unknown>
  statusEditable?: boolean
  statusLoading?: boolean
}>()

const emit = defineEmits<{
  (e: 'status-change', value: string): void
}>()

const statusOptions = PAYMENT_STATUS_OPTIONS

const canEditStatus = () => {
  const type = (props.row.type as string) || ''
  return props.statusEditable && (type === 'expense' || type === 'capital_expenditure')
}

const currentStatus = () => (props.row.payment_status as string | null) || 'paid'

const statusPill = () =>
  paymentStatusPill(
    getPaymentDisplayStatus({
      payment_status: props.row.payment_status as string | null,
      due_date: props.row.due_date as string | null
    }),
    props.row.type as string
  )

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
    <component
      :is="getDirectionIcon(row.type as string)"
      :size="18"
      class="text-ink-3 shrink-0 self-center"
    />

    <div class="min-w-0 flex-1 flex items-start justify-between gap-4">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 min-w-0 flex-wrap">
          <span class="text-small font-semibold text-ink truncate">
            {{ (row.description as string) || 'Ohne Beschreibung' }}
          </span>
        </div>
        <div class="text-label text-ink-3 tabular-nums mt-1">
          {{ formatDate(row.date as string) }}
        </div>
      </div>

      <div class="min-w-0 text-right">
        <div class="flex items-center justify-end gap-2">
          <component
            :is="row.account_type === 'private' ? PhUser : PhSuitcase"
            :size="15"
            class="text-ink-3"
          />
          <span class="text-small font-semibold tabular-nums text-ink">
            {{ formatCurrency(row.amount as number) }}
          </span>
        </div>
        <div class="flex items-center justify-end gap-1.5 mt-2 flex-wrap">
          <Badge v-if="row.category_name" variant="neutral">{{
            row.category_name as string
          }}</Badge>
          <Badge v-if="row._projectName" variant="neutral">{{ row._projectName as string }}</Badge>
          <InlineSelect
            v-if="canEditStatus()"
            :model-value="currentStatus()"
            :options="statusOptions"
            align="end"
            :display="statusPill()"
            :disabled="statusLoading"
            @update:model-value="handleStatusChange"
          />
          <StatusPill v-else :variant="statusPill().variant">{{ statusPill().label }}</StatusPill>
        </div>
      </div>
    </div>
  </div>
</template>

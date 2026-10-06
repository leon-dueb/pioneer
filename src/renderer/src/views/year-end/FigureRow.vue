<script setup lang="ts">
// One line of a year-end calculation: label left, amount right. A total gets the accounting
// double rule underneath.
import { computed } from 'vue'
import Tooltip from '../../components/ui/Tooltip.vue'
import { formatAmount, formatAmountWhole } from '../../lib/formatters'

const props = withDefaults(
  defineProps<{
    label: string
    amount: number
    /** Whole francs, as Formular 14 asks for. */
    whole?: boolean
    total?: boolean
    help?: string
  }>(),
  { whole: false, total: false, help: undefined }
)

const formatted = computed(() =>
  props.whole ? formatAmountWhole(props.amount) : formatAmount(props.amount)
)
</script>

<template>
  <div
    class="flex min-h-row items-center justify-between gap-4"
    :class="
      total
        ? 'border-t border-b-4 border-double border-t-line border-b-ink font-semibold text-ink'
        : 'border-b border-line-subtle text-ink-2'
    "
  >
    <span class="flex min-w-0 items-center gap-1 text-small">
      {{ label }}
      <Tooltip v-if="help" :text="help" />
    </span>
    <span class="text-small whitespace-nowrap text-ink tabular">
      <span class="text-ink-3">CHF</span> {{ formatted }}
    </span>
  </div>
</template>

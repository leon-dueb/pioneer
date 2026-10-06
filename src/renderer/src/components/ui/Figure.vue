<script setup lang="ts">
// A key figure: label above, the amount in the figure style, one line of context below. Amounts
// stay ink whatever their sign; a negative one carries a true minus. RollingFigure will replace
// the plain text with rolling digits behind this same API.
import { computed } from 'vue'
import { formatAmount } from '../../lib/formatters'

const props = defineProps<{
  label: string
  /** The amount in cents. */
  cents: number
  /** One line under the figure, e.g. what it counts. */
  note?: string
}>()

const amount = computed(() => formatAmount(props.cents / 100))
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <p class="text-label font-medium text-ink-2">{{ label }}</p>
    <p class="flex items-baseline gap-1.5 text-ink whitespace-nowrap">
      <span class="text-small text-ink-3">CHF</span>
      <span class="text-figure font-medium tabular">{{ amount }}</span>
    </p>
    <p v-if="note" class="text-label text-ink-3">{{ note }}</p>
  </div>
</template>

<script setup lang="ts">
// A key figure (design system: RollingFigure): label above, the amount in the figure style, one
// line of context below. Amounts stay ink whatever their sign; a negative one carries a true
// minus. The digits roll only when the caller passes `roll`, i.e. for a change the user caused
// while the figure was on screen; loads and year switches swap the value in place.
import { computed } from 'vue'
import { formatAmount } from '../../lib/formatters'
import RollingDigits from './RollingDigits.vue'

const props = withDefaults(
  defineProps<{
    label: string
    /** The amount in cents. */
    cents: number
    /** One line under the figure, e.g. what it counts. */
    note?: string
    /** Roll the digits on the next change of `cents`. */
    roll?: boolean
  }>(),
  { note: undefined, roll: false }
)

const amount = computed(() => formatAmount(props.cents / 100))
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <p class="text-label font-medium text-ink-2">{{ label }}</p>
    <p class="flex items-baseline gap-1.5 text-ink whitespace-nowrap">
      <span class="text-small text-ink-3" aria-hidden="true">CHF</span>
      <RollingDigits
        class="text-figure font-medium"
        :text="amount"
        :animate="roll"
        :announce="`CHF ${amount}`"
      />
    </p>
    <p v-if="note" class="text-label text-ink-3">{{ note }}</p>
  </div>
</template>

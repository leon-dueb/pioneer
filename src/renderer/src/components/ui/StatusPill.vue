<script setup lang="ts">
import { computed } from 'vue'
import type { StatusVariant } from '../../lib/formatters'

const props = withDefaults(defineProps<{ variant?: StatusVariant }>(), { variant: 'neutral' })

// Status colours only; signal is the brand and never stands for a state.
const tone = computed(() => {
  switch (props.variant) {
    case 'positive':
      return 'bg-positive-wash text-positive'
    case 'caution':
      return 'bg-caution-wash text-caution'
    case 'negative':
      return 'bg-negative-wash text-negative'
    default:
      // The ring keeps the pill visible on a hovered row, which shares its ground.
      return 'bg-hover text-ink-2 ring-1 ring-inset ring-line-subtle'
  }
})
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-label font-medium whitespace-nowrap"
    :class="tone"
  >
    <span class="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
    <slot />
  </span>
</template>

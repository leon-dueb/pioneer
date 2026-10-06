<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  variant?: 'success' | 'danger' | 'warning' | 'info' | 'neutral'
}>()

const classes = computed(() => {
  switch (props.variant) {
    case 'success':
      return 'bg-positive-wash text-positive'
    case 'danger':
      return 'bg-negative-wash text-negative'
    case 'warning':
      return 'bg-caution-wash text-caution'
    case 'info':
      return 'bg-hover text-ink-2'
    default:
      return 'bg-hover text-ink-2'
  }
})
</script>

<template>
  <span
    :class="[
      'inline-flex items-center gap-1 rounded-md rounded-md',
      'px-2.5 py-1 text-label font-semibold leading-none',
      classes
    ]"
  >
    <slot />
  </span>
</template>

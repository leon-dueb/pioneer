<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  variant?: 'success' | 'danger' | 'warning' | 'info' | 'neutral'
}>()

const classes = computed(() => {
  switch (props.variant) {
    case 'success':
      return 'bg-success-bg text-success'
    case 'danger':
      return 'bg-danger-bg text-danger'
    case 'warning':
      return 'bg-warning-bg text-warning'
    case 'info':
      return 'bg-info-bg text-info'
    default:
      return 'bg-bg-hover text-text-secondary'
  }
})
</script>

<template>
  <span
    :class="[
      'inline-flex items-center gap-1 ui-card rounded-lg',
      'px-2.5 py-1 text-xs font-semibold leading-none',
      classes
    ]"
  >
    <slot />
  </span>
</template>

<script setup lang="ts">
import type { Component } from 'vue'

const props = withDefaults(
  defineProps<{
    icon: Component
    label: string
    variant?: 'default' | 'danger' | 'primary'
    size?: 'sm' | 'md'
    disabled?: boolean
    loading?: boolean
  }>(),
  {
    variant: 'default',
    size: 'sm',
    disabled: false,
    loading: false,
  }
)

defineEmits<{
  (e: 'click', event: MouseEvent): void
}>()

const iconSize = props.size === 'sm' ? 15 : 17
</script>

<template>
  <button
    type="button"
    :title="label"
    :aria-label="label"
    :disabled="disabled || loading"
    @click="$emit('click', $event)"
    class="inline-flex items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 disabled:cursor-not-allowed"
    :class="[
      size === 'sm' ? 'p-1.5' : 'p-2',
      variant === 'danger'
        ? 'text-text-muted hover:text-danger hover:bg-danger-bg'
        : variant === 'primary'
          ? 'text-accent hover:bg-accent-bg'
          : 'text-text-muted hover:text-text-primary hover:bg-bg-hover',
    ]"
  >
    <component :is="icon" :size="iconSize" />
  </button>
</template>

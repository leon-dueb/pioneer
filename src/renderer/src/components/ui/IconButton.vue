<script setup lang="ts">
import type { Component } from 'vue'

withDefaults(
  defineProps<{
    icon: Component
    /** Accessible name, also shown as the native tooltip. */
    label: string
    variant?: 'default' | 'danger'
    size?: 'default' | 'sm'
    disabled?: boolean
  }>(),
  {
    variant: 'default',
    size: 'default',
    disabled: false
  }
)
</script>

<template>
  <button
    type="button"
    :title="label"
    :aria-label="label"
    :disabled="disabled"
    class="inline-flex shrink-0 items-center justify-center rounded-sm text-ink-2 transition duration-hover ease-out enabled:hover:bg-hover enabled:active:translate-y-px enabled:active:scale-98 enabled:active:bg-pressed enabled:active:duration-press disabled:cursor-not-allowed disabled:opacity-45"
    :class="[
      size === 'sm' ? 'size-control-sm' : 'size-control',
      variant === 'danger' ? 'enabled:hover:text-negative' : 'enabled:hover:text-ink'
    ]"
  >
    <component
      :is="icon"
      :class="size === 'sm' ? 'size-icon-dense' : 'size-icon'"
      aria-hidden="true"
    />
  </button>
</template>

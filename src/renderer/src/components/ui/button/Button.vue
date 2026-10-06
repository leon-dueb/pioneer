<script setup lang="ts">
import { computed } from 'vue'
import { PhCircleNotch } from '@phosphor-icons/vue'

const props = defineProps<{
  variant?:
    | 'primary'
    | 'secondary'
    | 'ghost'
    | 'danger'
    | 'default'
    | 'destructive'
    | 'outline'
    | 'link'
  size?: 'sm' | 'md' | 'lg' | 'default' | 'icon'
  loading?: boolean
  iconOnly?: boolean
  disabled?: boolean
}>()

// text-on-signal (not text-white): both --accent and --danger invert
// luminance between themes (dark, saturated in light mode; pale in dark
// mode — see main.css), so a hardcoded white foreground goes illegible on
// the dark-mode pale variants. --accent-ink is a general "ink on a
// saturated/light theme surface" pair (near-white in light mode,
// near-black in dark mode) that stays readable on both --accent and
// --danger since they invert the same way.
const variantClasses = computed(() => {
  switch (props.variant) {
    case 'primary':
    case 'default':
      return 'bg-signal text-on-signal hover:bg-signal-hover active:opacity-90'
    case 'secondary':
    case 'outline':
      return 'bg-surface text-ink border border-line hover:bg-hover active:bg-pressed'
    case 'ghost':
      return 'bg-transparent text-ink-2 hover:bg-hover hover:text-ink active:bg-pressed'
    case 'danger':
    case 'destructive':
      return 'bg-negative text-on-signal hover:opacity-90 active:opacity-80'
    case 'link':
      return 'bg-transparent text-signal-text underline-offset-4 hover:underline'
    default:
      return 'bg-signal text-on-signal hover:bg-signal-hover active:opacity-90'
  }
})

const sizeClasses = computed(() => {
  if (props.iconOnly || props.size === 'icon') {
    return 'h-11 w-11 p-0 rounded-md'
  }
  switch (props.size) {
    case 'sm':
      return 'h-9 px-3.5 text-small rounded-md'
    case 'lg':
      return 'h-12 px-6 text-body rounded-md'
    case 'md':
    case 'default':
    default:
      return 'h-10 px-5 text-small rounded-md'
  }
})
</script>

<template>
  <button
    :disabled="disabled || loading"
    :aria-disabled="disabled || loading"
    :aria-busy="loading"
    :class="[
      'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold',
      'transition-colors duration-100',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2',
      'disabled:pointer-events-none disabled:opacity-50',
      variantClasses,
      sizeClasses
    ]"
    v-bind="$attrs"
  >
    <PhCircleNotch v-if="loading" class="w-4 h-4 animate-spin" aria-hidden="true" />
    <slot v-if="!loading" />
    <span v-if="loading" class="sr-only">Wird geladen…</span>
  </button>
</template>

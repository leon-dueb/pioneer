<script setup lang="ts">
import { computed, type Component } from 'vue'
import { PhCircleNotch } from '@phosphor-icons/vue'
import Kbd from './Kbd.vue'

const props = withDefaults(
  defineProps<{
    variant?: 'default' | 'signal' | 'ghost' | 'danger'
    size?: 'default' | 'sm'
    type?: 'button' | 'submit' | 'reset'
    loading?: boolean
    disabled?: boolean
    icon?: Component
    kbd?: string
  }>(),
  {
    variant: 'default',
    size: 'default',
    type: 'button',
    loading: false,
    disabled: false,
    icon: undefined,
    kbd: undefined
  }
)

// Hover and press only apply while enabled, so a disabled or loading button stays put.
const variantClasses = computed(() => {
  switch (props.variant) {
    case 'signal':
      return 'border-signal bg-signal font-semibold text-on-signal enabled:hover:border-signal-hover enabled:hover:bg-signal-hover enabled:active:border-signal-press enabled:active:bg-signal-press'
    case 'ghost':
      return 'border-transparent bg-transparent text-ink-2 enabled:hover:bg-hover enabled:hover:text-ink enabled:active:bg-pressed'
    case 'danger':
      return 'border-line-control bg-transparent text-negative enabled:hover:bg-hover enabled:active:bg-pressed'
    default:
      return 'border-line-control bg-surface text-ink enabled:hover:bg-hover enabled:active:bg-pressed'
  }
})

const sizeClasses = computed(() =>
  props.size === 'sm'
    ? 'h-control-sm px-2 text-small [&_svg]:size-icon-dense'
    : 'h-control px-3 text-body [&_svg]:size-icon'
)
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
    class="relative inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-sm border font-medium transition duration-hover ease-out select-none enabled:active:translate-y-px enabled:active:scale-98 enabled:active:duration-press [&_svg]:shrink-0"
    :class="[
      variantClasses,
      sizeClasses,
      disabled && 'cursor-not-allowed opacity-45',
      loading && 'cursor-wait'
    ]"
  >
    <!-- The label stays in the flow while loading, so the button keeps its width. -->
    <span
      class="inline-flex items-center"
      :class="[size === 'sm' ? 'gap-1.5' : 'gap-2', loading && 'invisible']"
    >
      <component :is="icon" v-if="icon" aria-hidden="true" />
      <slot />
      <Kbd v-if="kbd" :class="variant === 'signal' && 'border-on-signal text-on-signal'">
        {{ kbd }}
      </Kbd>
    </span>
    <span v-if="loading" class="absolute inset-0 flex items-center justify-center">
      <PhCircleNotch class="animate-spin" aria-hidden="true" />
      <span class="sr-only">Wird geladen…</span>
    </span>
  </button>
</template>

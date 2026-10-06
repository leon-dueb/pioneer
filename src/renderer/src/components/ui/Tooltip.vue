<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'
import { PhInfo } from '@phosphor-icons/vue'

withDefaults(
  defineProps<{
    text: string
    title?: string
    side?: 'top' | 'right' | 'bottom' | 'left'
    /** Accessible name of the default info button; unused with a custom trigger. */
    label?: string
    /** Keeps the trigger but never shows the tooltip, e.g. while the label is visible anyway. */
    disabled?: boolean
  }>(),
  {
    title: '',
    side: 'top',
    label: 'Erklärung anzeigen',
    disabled: false
  }
)
</script>

<template>
  <TooltipRoot :disabled="disabled">
    <TooltipTrigger as-child>
      <slot>
        <button
          type="button"
          :aria-label="label"
          class="inline-flex size-control-sm shrink-0 items-center justify-center rounded-sm text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <PhInfo class="size-icon-dense" aria-hidden="true" />
        </button>
      </slot>
    </TooltipTrigger>
    <TooltipPortal>
      <TooltipContent
        :side="side"
        :side-offset="4"
        :collision-padding="8"
        class="tooltip z-tooltip max-w-(--size-dialog) rounded-sm bg-raised px-3 py-2 text-small shadow-float"
      >
        <p v-if="title" class="font-semibold text-ink">{{ title }}</p>
        <p :class="title ? 'mt-1 text-ink-2' : 'text-ink'">{{ text }}</p>
      </TooltipContent>
    </TooltipPortal>
  </TooltipRoot>
</template>

<style scoped>
.tooltip[data-state='delayed-open'],
.tooltip[data-state='instant-open'] {
  animation: tooltip-in var(--duration-reveal) var(--ease-travel);
}

.tooltip[data-state='closed'] {
  animation: tooltip-out var(--duration-reveal) var(--ease-travel);
}

@keyframes tooltip-in {
  from {
    opacity: 0;
  }
}

@keyframes tooltip-out {
  to {
    opacity: 0;
  }
}
</style>

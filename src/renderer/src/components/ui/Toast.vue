<script setup lang="ts">
import { computed } from 'vue'
import { PhCheck, PhInfo, PhWarning, PhWarningCircle, PhX } from '@phosphor-icons/vue'
import Logo from './Logo.vue'
import type { ToastType, ToastAction } from '../../composables/useToast'

const props = defineProps<{
  id: number
  type: ToastType
  message: string
  action?: ToastAction
  actionRunning?: boolean
}>()

const emit = defineEmits<{
  (e: 'dismiss', id: number): void
  (e: 'run-action', id: number): void
}>()

// Icons stay small and quiet; only the success check and the error mark carry a colour.
const icon = computed(() => {
  switch (props.type) {
    case 'success':
      return { component: PhCheck, class: 'text-positive' }
    case 'error':
      return { component: PhWarningCircle, class: 'text-negative' }
    case 'warning':
      return { component: PhWarning, class: 'text-ink-2' }
    case 'info':
      return { component: PhInfo, class: 'text-ink-2' }
    default:
      return null
  }
})

// Only errors interrupt the screen reader; everything else waits its turn.
const liveRole = computed(() => (props.type === 'error' ? 'alert' : 'status'))
const livePoliteness = computed(() => (props.type === 'error' ? 'assertive' : 'polite'))
</script>

<template>
  <div
    :role="liveRole"
    :aria-live="livePoliteness"
    aria-atomic="true"
    class="flex max-w-(--size-dialog) items-center gap-3 rounded-md bg-raised py-2.5 pr-2 pl-4 text-body text-ink shadow-float"
  >
    <Logo v-if="type === 'milestone'" class="size-icon" aria-hidden="true" />
    <component
      :is="icon.component"
      v-else-if="icon"
      class="size-icon-dense shrink-0"
      :class="icon.class"
      aria-hidden="true"
    />
    <p class="min-w-0 flex-1">{{ message }}</p>
    <button
      v-if="action"
      type="button"
      :disabled="actionRunning"
      :aria-busy="actionRunning || undefined"
      class="shrink-0 cursor-pointer rounded-xs px-1 font-medium text-signal-text transition-colors duration-hover hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
      @click="emit('run-action', id)"
    >
      {{ action.label }}
    </button>
    <button
      type="button"
      class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xs p-1 text-ink-3 transition-colors duration-hover hover:bg-hover hover:text-ink"
      aria-label="Benachrichtigung schliessen"
      @click="emit('dismiss', id)"
    >
      <PhX class="size-icon-dense" aria-hidden="true" />
    </button>
  </div>
</template>

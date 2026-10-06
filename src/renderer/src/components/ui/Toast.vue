<script setup lang="ts">
import { computed } from 'vue'
import { PhCheckCircle, PhXCircle, PhWarning, PhInfo, PhX } from '@phosphor-icons/vue'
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

const config = computed(() => {
  switch (props.type) {
    case 'success':
      return {
        icon: PhCheckCircle,
        class: 'text-positive',
        bg: 'bg-positive-wash border-positive/30'
      }
    case 'error':
      return { icon: PhXCircle, class: 'text-negative', bg: 'bg-negative-wash border-negative/30' }
    case 'warning':
      return { icon: PhWarning, class: 'text-caution', bg: 'bg-caution-wash border-caution/30' }
    default:
      return { icon: PhInfo, class: 'text-ink-2', bg: 'bg-hover border-line/30' }
  }
})

// Only errors are interruptive enough to warrant an assertive live region
// (role="alert"); plain confirmations/info/warning toasts use a polite
// status region so they don't cut off whatever the screen reader is
// currently announcing. Previously every toast used role="alert"
// aria-live="assertive" regardless of type.
const liveRole = computed(() => (props.type === 'error' ? 'alert' : 'status'))
const livePoliteness = computed(() => (props.type === 'error' ? 'assertive' : 'polite'))
</script>

<template>
  <div
    :role="liveRole"
    :aria-live="livePoliteness"
    aria-atomic="true"
    :class="[
      'flex items-start gap-3 w-80 rounded-md border px-4 py-3 shadow-float',
      'bg-raised text-ink',
      config.bg
    ]"
  >
    <component
      :is="config.icon"
      :class="['w-4 h-4 mt-0.5 shrink-0', config.class]"
      aria-hidden="true"
    />
    <p class="flex-1 text-small leading-snug">{{ message }}</p>
    <button
      v-if="action"
      type="button"
      :disabled="actionRunning"
      :aria-busy="actionRunning || undefined"
      @click="emit('run-action', id)"
      class="shrink-0 text-small font-medium text-signal-text hover:underline disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus-ring rounded-sm"
    >
      {{ action.label }}
    </button>
    <button
      @click="emit('dismiss', id)"
      class="shrink-0 text-ink-3 hover:text-ink transition-colors duration-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus-ring rounded-sm"
      aria-label="Benachrichtigung schliessen"
    >
      <PhX class="w-4 h-4" aria-hidden="true" />
    </button>
  </div>
</template>

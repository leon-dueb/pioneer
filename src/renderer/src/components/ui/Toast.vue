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
      return { icon: PhCheckCircle, class: 'text-success', bg: 'bg-success-bg border-success/30' }
    case 'error':
      return { icon: PhXCircle, class: 'text-danger', bg: 'bg-danger-bg border-danger/30' }
    case 'warning':
      return { icon: PhWarning, class: 'text-warning', bg: 'bg-warning-bg border-warning/30' }
    default:
      return { icon: PhInfo, class: 'text-info', bg: 'bg-info-bg border-info/30' }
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
      'flex items-start gap-3 w-80 rounded-lg border px-4 py-3 shadow-lg',
      'bg-bg-elevated text-text-primary',
      config.bg
    ]"
  >
    <component
      :is="config.icon"
      :class="['w-4 h-4 mt-0.5 shrink-0', config.class]"
      aria-hidden="true"
    />
    <p class="flex-1 text-sm leading-snug">{{ message }}</p>
    <button
      v-if="action"
      type="button"
      :disabled="actionRunning"
      :aria-busy="actionRunning || undefined"
      @click="emit('run-action', id)"
      class="shrink-0 text-sm font-medium text-accent hover:underline disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
    >
      {{ action.label }}
    </button>
    <button
      @click="emit('dismiss', id)"
      class="shrink-0 text-text-muted hover:text-text-primary transition-colors duration-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
      aria-label="Benachrichtigung schliessen"
    >
      <PhX class="w-4 h-4" aria-hidden="true" />
    </button>
  </div>
</template>

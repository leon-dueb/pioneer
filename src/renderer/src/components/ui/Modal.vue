<script lang="ts">
// Module-scoped (shared across ALL Modal instances) stack of currently-open modal
// tokens. This lets only the topmost modal respond to Escape / trap Tab focus,
// and ensures document.body scroll-lock is only released once every modal has
// closed (rather than being toggled per-instance).
const modalStack: symbol[] = []
</script>

<script setup lang="ts">
import { ref, watch, nextTick, onUnmounted, computed } from 'vue'
import { PhX } from '@phosphor-icons/vue'

const props = defineProps<{
  open: boolean
  title?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  closeOnEscape?: boolean
  closeOnBackdrop?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const panelRef = ref<HTMLElement | null>(null)
const titleId = `modal-title-${Math.random().toString(36).slice(2)}`

// Unique token identifying this modal instance within the shared stack.
const instanceToken = Symbol('modal')

const maxWidth = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'max-w-[540px]'
    case 'lg':
      return 'max-w-[980px]'
    case 'xl':
      return 'max-w-[1200px]'
    default:
      return 'max-w-[760px]'
  }
})

// Focusable elements selector
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ')

function getFocusable(): HTMLElement[] {
  return panelRef.value ? Array.from(panelRef.value.querySelectorAll<HTMLElement>(FOCUSABLE)) : []
}

function isTopmost(): boolean {
  return modalStack[modalStack.length - 1] === instanceToken
}

function trapFocus(e: KeyboardEvent) {
  if (e.key !== 'Tab') return
  if (!isTopmost()) return
  const focusable = getFocusable()
  if (!focusable.length) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]

  if (e.shiftKey) {
    if (document.activeElement === first) {
      e.preventDefault()
      last.focus()
    }
  } else {
    if (document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
}

function onEscape(e: KeyboardEvent) {
  if (e.key !== 'Escape' || props.closeOnEscape === false) return
  if (!isTopmost()) return
  emit('close')
}

function pushToStack() {
  if (modalStack.includes(instanceToken)) return
  const wasEmpty = modalStack.length === 0
  modalStack.push(instanceToken)
  if (wasEmpty) document.body.style.overflow = 'hidden'
}

function removeFromStack() {
  const idx = modalStack.indexOf(instanceToken)
  if (idx !== -1) modalStack.splice(idx, 1)
  if (modalStack.length === 0) document.body.style.overflow = ''
}

let previouslyFocused: HTMLElement | null = null

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      previouslyFocused = document.activeElement as HTMLElement
      document.addEventListener('keydown', onEscape)
      document.addEventListener('keydown', trapFocus)
      pushToStack()
      await nextTick()
      const autofocusTarget = panelRef.value?.querySelector<HTMLElement>(
        '[data-autofocus], [autofocus]'
      )
      const focusable = getFocusable()
      if (autofocusTarget) {
        autofocusTarget.focus()
        return
      }
      if (focusable.length) focusable[0].focus()
    } else {
      document.removeEventListener('keydown', onEscape)
      document.removeEventListener('keydown', trapFocus)
      removeFromStack()
      previouslyFocused?.focus()
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  document.removeEventListener('keydown', onEscape)
  document.removeEventListener('keydown', trapFocus)
  removeFromStack()
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-100 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-5"
        style="background: rgba(0, 0, 0, 0.4); backdrop-filter: blur(2px)"
        @click.self="props.closeOnBackdrop === false ? null : emit('close')"
      >
        <Transition
          enter-active-class="transition-all duration-150 ease-out"
          enter-from-class="opacity-0 scale-95"
          enter-to-class="opacity-100 scale-100"
          leave-active-class="transition-all duration-100 ease-in"
          leave-from-class="opacity-100 scale-100"
          leave-to-class="opacity-0 scale-95"
        >
          <div
            v-if="open"
            ref="panelRef"
            role="dialog"
            aria-modal="true"
            :aria-labelledby="title ? titleId : undefined"
            :class="[
              'relative w-full bg-bg-elevated ui-card shadow-xl',
              'flex flex-col max-h-[90vh]',
              maxWidth
            ]"
          >
            <!-- Header -->
            <div
              class="flex items-center justify-between px-6 py-4 border-b border-border-subtle shrink-0"
            >
              <h2 v-if="title" :id="titleId" class="text-base font-semibold text-text-primary">
                {{ title }}
              </h2>
              <slot v-else name="title" />
              <button
                @click="emit('close')"
                class="ml-auto flex items-center justify-center w-7 h-7 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Dialog schliessen"
              >
                <PhX :size="16" aria-hidden="true" />
              </button>
            </div>

            <!-- Body -->
            <div class="flex-1 overflow-y-auto px-6 py-6 sm:px-7">
              <slot name="body">
                <slot />
              </slot>
            </div>

            <!-- Footer -->
            <div
              v-if="$slots.footer"
              class="flex items-center justify-end gap-3 px-6 py-4 border-t border-border-subtle shrink-0"
            >
              <slot name="footer" />
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

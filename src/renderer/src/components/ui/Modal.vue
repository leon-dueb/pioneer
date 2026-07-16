<script setup lang="ts">
import { ref, computed } from 'vue'
import { PhX } from '@phosphor-icons/vue'
import { useOverlayBehavior } from '../../composables/useOverlayBehavior'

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

// Focus trap, Escape and body scroll-lock — shared with SidePanel so the two
// coordinate when stacked (e.g. a confirm dialog opened from a detail panel).
useOverlayBehavior({
  isOpen: () => props.open,
  panelRef,
  onEscape: () => emit('close'),
  closeOnEscape: () => props.closeOnEscape !== false,
})

const maxWidth = computed(() => {
  switch (props.size) {
    case 'sm': return 'max-w-[540px]'
    case 'lg': return 'max-w-[980px]'
    case 'xl': return 'max-w-[1200px]'
    default:   return 'max-w-[760px]'
  }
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
        style="background: rgba(0,0,0,0.4); backdrop-filter: blur(2px);"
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
              maxWidth,
            ]"
          >
            <!-- Header -->
            <div class="flex items-center justify-between px-6 py-4 border-b border-border-subtle shrink-0">
              <h2
                v-if="title"
                :id="titleId"
                class="text-base font-semibold text-text-primary"
              >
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

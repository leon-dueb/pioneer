<script setup lang="ts">
import { ref, computed } from 'vue'
import { PhX } from '@phosphor-icons/vue'
import { useOverlayBehavior } from '../../composables/useOverlayBehavior'

const props = defineProps<{
  open: boolean
  title?: string
  size?: 'md' | 'lg' | 'xl'
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const panelRef = ref<HTMLElement | null>(null)

const panelWidth = computed(() => {
  switch (props.size) {
    case 'lg': return 'w-[640px]'
    case 'xl': return 'w-[720px]'
    case 'md':
    default:   return 'w-[580px]'
  }
})

// Previously this listened for Escape at the document with no notion of
// stacking, so a dialog opened from inside the panel closed both at once. The
// shared stack means only the topmost overlay reacts; it also adds the focus
// trap and body scroll-lock the panel never had.
useOverlayBehavior({
  isOpen: () => props.open,
  panelRef,
  onEscape: () => emit('close'),
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-[39]" @click="emit('close')" />
    <Transition name="slide-panel">
      <div
        v-if="open"
        ref="panelRef"
        role="dialog"
        aria-modal="true"
        :class="[
          'fixed top-0 right-0 bottom-0 bg-bg-elevated border-l border-border-subtle ui-card z-40 flex flex-col overflow-hidden',
          'shadow-lg',
          panelWidth
        ]"
      >
        <!-- Header -->
        <div class="flex items-center justify-between h-14 px-6 border-b border-border-subtle shrink-0">
          <span class="ui-section-title text-text-primary">{{ title }}</span>
          <button
            type="button"
            class="h-10 w-10 flex items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label="Panel schliessen"
            @click="emit('close')"
          >
            <PhX :size="16" aria-hidden="true" />
          </button>
        </div>
        <!-- Body -->
        <div class="flex-1 overflow-y-auto px-6 py-6">
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.slide-panel-enter-active { transition: transform 0.25s ease; }
.slide-panel-leave-active { transition: transform 0.2s ease; }
.slide-panel-enter-from,
.slide-panel-leave-to { transform: translateX(100%); }
</style>

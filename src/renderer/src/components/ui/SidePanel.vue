<script setup lang="ts">
import { onMounted, onUnmounted, computed, ref, watch, nextTick } from 'vue'
import { PhX } from '@phosphor-icons/vue'

const props = defineProps<{
  open: boolean
  title?: string
  size?: 'md' | 'lg' | 'xl'
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const panelWidth = computed(() => {
  switch (props.size) {
    case 'lg':
      return 'w-[640px]'
    case 'xl':
      return 'w-[720px]'
    case 'md':
    default:
      return 'w-[580px]'
  }
})

const panelRef = ref<HTMLElement | null>(null)
const titleId = `side-panel-title-${Math.random().toString(36).slice(2)}`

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

function onKeydown(e: KeyboardEvent) {
  if (!props.open) return
  if (e.key === 'Escape') {
    emit('close')
    return
  }
  if (e.key !== 'Tab') return
  const focusable = getFocusable()
  if (!focusable.length) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (e.shiftKey) {
    if (document.activeElement === first || !panelRef.value?.contains(document.activeElement)) {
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

let previouslyFocused: HTMLElement | null = null

// Focus trap + restore-focus-on-close, mirroring Modal.vue's behaviour: a
// SidePanel is a full dialog overlay (per the plan's "add proper dialog
// semantics ... to overlays that lack them"), and previously had neither
// role="dialog"/aria-modal nor any focus management beyond Escape-to-close.
watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      previouslyFocused = document.activeElement as HTMLElement
      await nextTick()
      const autofocusTarget = panelRef.value?.querySelector<HTMLElement>(
        '[data-autofocus], [autofocus]'
      )
      const focusable = getFocusable()
      if (autofocusTarget) {
        autofocusTarget.focus()
      } else if (focusable.length) {
        focusable[0].focus()
      } else {
        panelRef.value?.focus()
      }
    } else {
      previouslyFocused?.focus()
    }
  }
)

onMounted(() => document.addEventListener('keydown', onKeydown))
onUnmounted(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-dialog" @click="emit('close')" />
    <Transition name="slide-panel">
      <div
        v-if="open"
        ref="panelRef"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        tabindex="-1"
        :class="[
          'fixed top-0 right-0 bottom-0 bg-raised border-l border-line-subtle rounded-md flex flex-col overflow-hidden',
          'shadow-float',
          panelWidth
        ]"
        style="z-index: calc(var(--layer-dialog) + 1)"
      >
        <!-- Header -->
        <div
          class="flex items-center justify-between h-14 px-6 border-b border-line-subtle shrink-0"
        >
          <span :id="titleId" class="text-heading font-semibold select-none text-ink">{{
            title
          }}</span>
          <button
            type="button"
            class="h-10 w-10 flex items-center justify-center rounded-md text-ink-3 hover:text-ink hover:bg-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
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
.slide-panel-enter-active {
  transition: transform 0.25s ease;
}
.slide-panel-leave-active {
  transition: transform 0.2s ease;
}
.slide-panel-enter-from,
.slide-panel-leave-to {
  transform: translateX(100%);
}
</style>

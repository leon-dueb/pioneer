<script setup lang="ts">
import { computed, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    text?: string
    title?: string
    position?: 'top' | 'bottom'
    maxWidthClass?: string
  }>(),
  {
    text: '',
    title: '',
    position: 'top',
    maxWidthClass: 'max-w-[20rem]'
  }
)

const isOpen = ref(false)

const panelPositionClass = computed(() => {
  if (props.position === 'bottom') {
    return 'top-[calc(100%+0.55rem)] left-1/2 -translate-x-1/2 origin-top'
  }
  return 'bottom-[calc(100%+0.55rem)] left-1/2 -translate-x-1/2 origin-bottom'
})
</script>

<template>
  <div
    class="relative inline-flex"
    @mouseenter="isOpen = true"
    @mouseleave="isOpen = false"
    @focusin="isOpen = true"
    @focusout="isOpen = false"
  >
    <slot />

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 scale-95"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="isOpen && (title || text)"
        role="tooltip"
        :class="[
          'pointer-events-none absolute z-[var(--z-dropdown)] w-max rounded-lg border border-border-strong bg-bg-elevated px-3 py-2 shadow-lg',
          panelPositionClass,
          maxWidthClass,
        ]"
      >
        <p v-if="title" class="ui-label text-xs text-text-primary">{{ title }}</p>
        <p class="text-xs leading-snug text-text-secondary" :class="title ? 'mt-1' : ''">
          {{ text }}
        </p>
      </div>
    </Transition>
  </div>
</template>

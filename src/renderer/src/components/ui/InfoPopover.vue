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
          'pointer-events-none absolute z-popover w-max rounded-md border border-line-control bg-raised px-3 py-2 shadow-float',
          panelPositionClass,
          maxWidthClass
        ]"
      >
        <p v-if="title" class="font-medium select-none text-label text-ink">{{ title }}</p>
        <p class="text-label leading-snug text-ink-2" :class="title ? 'mt-1' : ''">
          {{ text }}
        </p>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
  size?: 'default' | 'sm' | 'lg' | 'icon'
}>()

const variantClasses = computed(() => {
  switch (props.variant) {
    case 'destructive': return 'bg-red-500 text-white hover:bg-red-600'
    case 'outline': return 'border border-neutral-700 hover:bg-neutral-800'
    case 'secondary': return 'bg-neutral-800 text-white hover:bg-neutral-700'
    case 'ghost': return 'hover:bg-neutral-800'
    case 'link': return 'underline-offset-4 hover:underline text-neutral-50'
    default: return 'bg-white text-black hover:bg-neutral-200'
  }
})

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'sm': return 'h-9 px-3 rounded-md'
    case 'lg': return 'h-11 px-8 rounded-md'
    case 'icon': return 'h-10 w-10'
    default: return 'h-10 px-4 py-2 rounded-lg'
  }
})
</script>

<template>
  <button
    :class="[
      'inline-flex items-center justify-center whitespace-nowrap text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
      variantClasses,
      sizeClasses,
      $attrs.class
    ]"
  >
    <slot />
  </button>
</template>

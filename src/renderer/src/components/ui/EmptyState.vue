<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  icon?: Component
  title: string
  /** One line of dry copy. */
  description?: string
}>()

defineSlots<{
  /** The action, usually one Button. */
  default?: () => unknown
  /** Reserved for the monoline drawings built from the logo geometry; replaces the icon. */
  drawing?: () => unknown
}>()
</script>

<template>
  <!-- The one place Pioneer centres content. -->
  <div class="flex flex-col items-center justify-center gap-4 p-12 text-center">
    <div v-if="$slots.drawing" class="text-ink-3" aria-hidden="true">
      <slot name="drawing" />
    </div>
    <component :is="icon" v-else-if="icon" class="size-12 text-ink-3" aria-hidden="true" />
    <div class="flex flex-col items-center gap-1">
      <h3 class="text-heading font-semibold text-ink">{{ title }}</h3>
      <p v-if="description" class="max-w-measure text-body text-ink-2">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="mt-2">
      <slot />
    </div>
  </div>
</template>

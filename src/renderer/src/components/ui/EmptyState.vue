<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  icon?: Component
  title: string
  description?: string
}>()
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-4 py-16 px-6 text-center">
    <div v-if="icon" class="text-text-muted" aria-hidden="true">
      <component :is="icon" class="w-12 h-12" />
    </div>
    <div class="flex flex-col gap-1.5">
      <h3 class="text-lg font-semibold text-text-primary">{{ title }}</h3>
      <p v-if="description" class="text-sm text-text-secondary max-w-xs">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="mt-2">
      <slot />
    </div>
  </div>
</template>

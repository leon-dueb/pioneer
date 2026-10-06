<script setup lang="ts">
// One block of an Inspector body; blocks are separated by a subtle rule.
defineProps<{
  title?: string
}>()

defineSlots<{
  /** A small action on the heading's right, e.g. a ghost Button. */
  action?: () => unknown
  default?: () => unknown
}>()
</script>

<template>
  <section class="border-b border-line-subtle py-4 last:border-b-0">
    <div v-if="title || $slots.action" class="mb-3 flex items-center justify-between gap-2">
      <h3 v-if="title" class="text-heading font-semibold text-ink">{{ title }}</h3>
      <slot name="action" />
    </div>
    <slot />
  </section>
</template>

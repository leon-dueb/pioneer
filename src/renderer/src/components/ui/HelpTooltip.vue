<script setup lang="ts">
import { PhEye } from '@phosphor-icons/vue'
import InfoPopover from './InfoPopover.vue'

defineProps<{
  text: string
  title?: string
}>()
</script>

<template>
  <InfoPopover :title="title" :text="text">
    <button
      type="button"
      class="inline-flex h-6 w-6 items-center justify-center rounded-full border border-line-subtle text-ink-3 transition-colors hover:border-line-control hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      :aria-label="title || text"
    >
      <PhEye :size="13" aria-hidden="true" />
    </button>
  </InfoPopover>
</template>

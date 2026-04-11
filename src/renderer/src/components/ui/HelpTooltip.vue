<script setup lang="ts">
import { PhInfo } from '@phosphor-icons/vue'

defineProps<{
  text: string
}>()
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center text-text-muted hover:text-text-secondary transition-colors"
    :title="text"
    :aria-label="text"
  >
    <PhInfo :size="14" />
  </button>
</template>

<script setup lang="ts">
// The empty result of a filtered list, for LedgerTable's #empty slot.
import { NO_RESULTS_TEXT } from '../../lib/list-state'
import Button from './Button.vue'

const emit = defineEmits<{
  /** "Filter entfernen": reset search and filters. */
  clear: []
}>()
</script>

<template>
  <div class="flex flex-col items-center gap-3 px-4 py-12 text-center">
    <p class="text-body text-ink-2">{{ NO_RESULTS_TEXT }}</p>
    <Button variant="ghost" size="sm" @click="emit('clear')">Filter entfernen</Button>
  </div>
</template>

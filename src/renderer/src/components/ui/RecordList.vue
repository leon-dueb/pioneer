<script setup lang="ts">
// Task 8 (Pioneer refinement): owns the loading/error/empty/filtered-empty
// chrome around a list of records (mockup: .records / .record rows).
// Domain-specific row rendering (which fields, formatting, selection
// highlight) stays entirely in the caller's default slot — this component
// deliberately does not know what a "record" looks like. See
// recordListState.ts for the (tested) state-precedence logic.
import { computed } from 'vue'
import { PhArrowClockwise } from '@phosphor-icons/vue'
import Button from './button/Button.vue'
import EmptyState from './EmptyState.vue'
import Icon from './Icon.vue'
import { resolveRecordListState } from './recordListState'

const props = defineProps<{
  loading: boolean
  error: string | null
  empty: boolean
  filteredEmpty: boolean
}>()

const emit = defineEmits<{
  (e: 'retry'): void
  (e: 'clear-filters'): void
}>()

const state = computed(() => resolveRecordListState(props))
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div v-if="state === 'loading'" class="flex flex-1 items-center justify-center py-16">
      <span class="text-small text-ink-3">Wird geladen…</span>
    </div>

    <div
      v-else-if="state === 'error'"
      role="alert"
      class="flex flex-1 items-center justify-center px-6 py-16"
    >
      <div class="flex flex-col items-center gap-3 text-center">
        <p class="text-small text-negative">{{ error }}</p>
        <Button variant="secondary" size="sm" @click="emit('retry')">
          <Icon :icon="PhArrowClockwise" :size="15" aria-hidden="true" />
          Erneut versuchen
        </Button>
      </div>
    </div>

    <div v-else-if="state === 'empty'" class="flex flex-1 items-center justify-center">
      <slot name="empty">
        <EmptyState title="Noch keine Einträge" />
      </slot>
    </div>

    <div v-else-if="state === 'filtered-empty'" class="flex flex-1 items-center justify-center">
      <slot name="filtered-empty">
        <EmptyState title="Keine Treffer" description="Kein Eintrag erfüllt die aktuellen Filter.">
          <Button variant="secondary" size="sm" @click="emit('clear-filters')"
            >Filter zurücksetzen</Button
          >
        </EmptyState>
      </slot>
    </div>

    <div v-else class="min-h-0 flex-1 overflow-y-auto">
      <slot />
    </div>
  </div>
</template>

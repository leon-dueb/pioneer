<script setup lang="ts">
// Task 8 (Pioneer refinement): owns the selected-record heading/actions/body
// chrome (mockup: .detail-header / .detail-actions / .document-field),
// distinct from RecordList's column-header row and from
// ResponsiveListDetail's own pane-level head (that one titles the whole
// list+detail pane, e.g. "Rechnungen"; this one titles the currently
// selected record, e.g. "INV-2026-008"). Used inside
// ResponsiveListDetail's desktop-detail/mobile-detail slots.
import { PhArrowLeft } from '@phosphor-icons/vue'
import Button from './button/Button.vue'
import Icon from './Icon.vue'

withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    eyebrow?: string
    /** Only the caller knows whether the narrow/full-page variant is active. */
    showBack?: boolean
    backLabel?: string
  }>(),
  {
    subtitle: '',
    eyebrow: '',
    showBack: false,
    backLabel: 'Zurück'
  }
)

defineEmits<{
  (e: 'back'): void
}>()
</script>

<template>
  <article class="flex h-full min-h-0 flex-col">
    <header
      class="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-border-subtle px-6 py-5"
    >
      <div class="flex min-w-0 items-start gap-3">
        <Button
          v-if="showBack"
          variant="secondary"
          size="sm"
          class="mt-0.5 shrink-0"
          @click="$emit('back')"
        >
          <Icon :icon="PhArrowLeft" :size="16" aria-hidden="true" />
          {{ backLabel }}
        </Button>

        <div class="min-w-0">
          <p v-if="eyebrow" class="ui-noselect mb-0.5 text-xs text-text-muted">{{ eyebrow }}</p>
          <h2 class="truncate text-lg font-semibold text-text-primary">{{ title }}</h2>
          <p v-if="subtitle" class="mt-0.5 text-sm text-text-secondary">{{ subtitle }}</p>
        </div>
      </div>

      <div v-if="$slots.actions" class="flex flex-wrap items-start justify-end gap-2">
        <slot name="actions" />
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-6 py-6">
      <slot />
    </div>
  </article>
</template>

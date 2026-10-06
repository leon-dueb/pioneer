<script setup lang="ts">
// The detail panel docked right of a LedgerTable (inside LedgerLayout's #inspector slot).
// Scrolls on its own under a sticky header with the title, the one main action and a "…" menu.
import { PhX } from '@phosphor-icons/vue'
import IconButton from './IconButton.vue'

withDefaults(
  defineProps<{
    title?: string
    /** Nothing selected: shows only a quiet hint. */
    empty?: boolean
  }>(),
  { title: '', empty: false }
)

const emit = defineEmits<{
  /** The close button; the view clears its selection. */
  close: []
}>()

defineSlots<{
  /** Replaces the title text, e.g. a title with a StatusPill. */
  title?: () => unknown
  /** The one main action, a Button (never the page's signal button). */
  primary?: () => unknown
  /** Further actions, usually a ui/Menu with a "…" IconButton trigger. */
  actions?: () => unknown
  /** The body: InspectorSection blocks. */
  default?: () => unknown
}>()
</script>

<template>
  <aside
    class="flex w-inspector-compact wide:w-inspector shrink-0 flex-col overflow-y-auto border-l border-line bg-surface"
    :aria-label="title || 'Details'"
  >
    <p v-if="empty" class="m-auto px-4 text-small text-ink-3">Wähle links einen Eintrag.</p>
    <template v-else>
      <header class="sticky top-0 z-sticky border-b border-line-subtle bg-surface px-4 pt-3 pb-3">
        <div class="flex items-start gap-2">
          <h2 class="min-w-0 flex-1 pt-1 text-heading font-semibold text-ink">
            <slot name="title">{{ title }}</slot>
          </h2>
          <IconButton :icon="PhX" label="Schliessen" size="sm" @click="emit('close')" />
        </div>
        <div v-if="$slots.primary || $slots.actions" class="mt-3 flex items-center gap-2">
          <slot name="primary" />
          <div class="ml-auto flex items-center gap-1">
            <slot name="actions" />
          </div>
        </div>
      </header>
      <div class="px-4">
        <slot />
      </div>
    </template>
  </aside>
</template>

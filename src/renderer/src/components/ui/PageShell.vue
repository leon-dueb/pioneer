<script setup lang="ts">
// Task 8 (Pioneer refinement): the shared page wrapper every screen should
// use instead of hand-rolling its own header + content padding. Wraps the
// existing PageHeader.vue (title/subtitle/eyebrow/back, drag region) and
// adds PageShell's own concern: consistent content padding, with an
// optional "narrow" centered column matching the mockup's
// `.page-body.narrow` (used for the overview-style screens whose content
// reads better at a constrained width than full-bleed).
import PageHeader from '../PageHeader.vue'

withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    eyebrow?: string
    backLabel?: string
    showBack?: boolean
    /** Constrain body content to a centered, narrower column (mockup: .page-body.narrow). */
    narrow?: boolean
  }>(),
  {
    subtitle: '',
    eyebrow: '',
    backLabel: 'Zurück',
    showBack: false,
    narrow: false
  }
)

defineEmits<{
  (e: 'back'): void
}>()
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <PageHeader
      class="px-6 pt-6 md:px-8 md:pt-8"
      :title="title"
      :subtitle="subtitle"
      :eyebrow="eyebrow"
      :back-label="backLabel"
      :show-back="showBack"
      @back="$emit('back')"
    >
      <template v-if="$slots.actions" #actions>
        <slot name="actions" />
      </template>
    </PageHeader>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <div :class="['px-6 py-6 md:px-8 md:py-8', narrow ? 'mx-auto w-full max-w-[1220px]' : '']">
        <slot />
      </div>
    </div>
  </div>
</template>

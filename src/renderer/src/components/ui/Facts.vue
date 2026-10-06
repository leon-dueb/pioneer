<script lang="ts">
export interface Fact {
  /** Names the #value-<key> slot; defaults to the label. */
  key?: string
  label: string
  /** Already formatted; empty values show a dash. */
  value?: string | number | null
  /** Tabular figures, for amounts, dates and counts. */
  numeric?: boolean
  /** Identifiers (IBAN, reference). */
  mono?: boolean
}
</script>

<script setup lang="ts">
// Label/value pairs in an Inspector section: label ink-2 left, value ink right.
defineProps<{
  items: Fact[]
}>()

defineSlots<{
  [K in `value-${string}`]?: (props: { item: Fact }) => unknown
}>()
</script>

<template>
  <dl class="flex flex-col gap-1.5 text-small">
    <div v-for="item in items" :key="item.key ?? item.label" class="flex items-baseline gap-4">
      <dt class="shrink-0 text-ink-2">{{ item.label }}</dt>
      <dd
        class="ml-auto min-w-0 text-right break-words"
        :class="[
          item.value == null || item.value === '' ? 'text-ink-3' : 'text-ink',
          item.numeric && 'tabular',
          item.mono && 'font-mono'
        ]"
      >
        <slot :name="`value-${item.key ?? item.label}`" :item="item">
          {{ item.value == null || item.value === '' ? '–' : item.value }}
        </slot>
      </dd>
    </div>
  </dl>
</template>

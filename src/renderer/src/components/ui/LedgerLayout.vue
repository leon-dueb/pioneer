<script setup lang="ts">
// A list view's body: ListToolbar on top, then one panel holding the LedgerTable (which scrolls
// itself) and the docked Inspector. Use inside <PageShell fill>, which hands it the full height.
defineSlots<{
  /** The ListToolbar. */
  toolbar?: () => unknown
  /** The LedgerTable, plus anything floating over it (positioned against this area). */
  default?: () => unknown
  /** The Inspector; leave empty for lists without a detail panel. */
  inspector?: () => unknown
}>()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 pt-4 pb-6">
    <slot name="toolbar" />
    <div class="flex min-h-0 flex-1 overflow-hidden rounded-md border border-line bg-surface">
      <div class="relative flex min-w-0 flex-1 flex-col">
        <slot />
      </div>
      <slot name="inspector" />
    </div>
  </div>
</template>

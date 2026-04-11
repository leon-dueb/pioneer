<template>
  <div
    class="rounded-lg border border-border-subtle bg-bg-surface text-text-primary shadow-none"
    v-bind="$attrs"
  >
    <div
      v-if="$slots.header"
      class="flex items-center px-5 py-4 border-b border-border-subtle"
    >
      <slot name="header" />
    </div>

    <div class="p-5">
      <slot />
    </div>

    <div
      v-if="$slots.footer"
      class="flex items-center justify-end gap-3 px-5 py-4 border-t border-border-subtle"
    >
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup lang="ts">
// The Einnahmen section's tabs. They are routes, not view state, so they
// render links with ui/Tabs.vue's look instead of reka's tablist.
const tabs = [
  { label: 'Rechnungen', to: '/invoices' },
  { label: 'Vorlagen', to: '/invoices/templates' }
]
</script>

<template>
  <nav aria-label="Einnahmen" class="flex gap-6">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.to"
      v-slot="{ href, navigate, isExactActive }"
      :to="tab.to"
      custom
    >
      <a
        :href="href"
        :aria-current="isExactActive ? 'page' : undefined"
        class="shrink-0 border-b-2 py-2 text-body whitespace-nowrap transition-colors duration-hover ease-out"
        :class="
          isExactActive ? 'border-ink text-ink' : 'border-transparent text-ink-2 hover:text-ink'
        "
        @click="navigate"
      >
        {{ tab.label }}
      </a>
    </RouterLink>
  </nav>
</template>

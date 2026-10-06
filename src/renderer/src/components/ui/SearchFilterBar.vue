<script setup lang="ts">
import { ref } from 'vue'
import { PhMagnifyingGlass, PhX, PhFunnelSimple } from '@phosphor-icons/vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    hasActiveFilters?: boolean
    defaultCollapsed?: boolean
  }>(),
  {
    placeholder: 'Suchen…',
    hasActiveFilters: false,
    defaultCollapsed: true
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'reset'): void
}>()

const isExpanded = ref(!props.defaultCollapsed)

const clearSearch = () => emit('update:modelValue', '')
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center gap-2">
      <div class="relative min-w-0 flex-1">
        <PhMagnifyingGlass
          :size="15"
          class="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
          aria-hidden="true"
        />
        <input
          :value="modelValue"
          type="text"
          :placeholder="placeholder"
          class="h-9 w-full rounded-lg pl-9 pr-9 text-sm bg-bg-surface border border-border focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent placeholder:text-text-muted transition-colors text-text-primary"
          @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        />
        <button
          v-if="modelValue"
          type="button"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors"
          aria-label="Suche löschen"
          @click="clearSearch"
        >
          <PhX :size="14" />
        </button>
      </div>

      <button
        type="button"
        class="filter-toggle filter-toggle--surface shrink-0"
        :class="isExpanded || hasActiveFilters ? 'filter-toggle--active' : ''"
        @click="isExpanded = !isExpanded"
      >
        <PhFunnelSimple :size="13" aria-hidden="true" />
        Filter
      </button>

      <button
        v-if="hasActiveFilters"
        type="button"
        class="flex items-center gap-1 h-8 px-2.5 text-sm rounded-lg text-text-muted hover:text-text-primary transition-colors shrink-0"
        aria-label="Filter zurücksetzen"
        @click="emit('reset')"
      >
        <PhX :size="13" aria-hidden="true" />
        Zurücksetzen
      </button>
    </div>

    <Transition name="filters-collapse">
      <div v-if="isExpanded" class="flex items-center gap-2 flex-wrap">
        <slot name="filters" />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* .filter-toggle / .filter-control are shared, app-wide utility classes used by
   filter controls across several views — defined in assets/main.css under
   @layer components, not here, so they aren't scoped to (or accidentally
   coupled to) this one component. Filter dropdowns live in ui/FilterSelect.vue. */
.filters-collapse-enter-active,
.filters-collapse-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.filters-collapse-enter-from,
.filters-collapse-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>

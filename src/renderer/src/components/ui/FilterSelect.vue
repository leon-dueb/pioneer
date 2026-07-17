<script setup lang="ts">
import { PhCaretDown } from '@phosphor-icons/vue'

defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    modelValue: string | number | null | undefined
    /** Renders the accent "filter is narrowing the list" treatment. */
    active?: boolean
  }>(),
  { active: false }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()
</script>

<template>
  <div class="filter-select-wrap" :class="active ? 'is-active' : ''">
    <select
      :value="modelValue ?? ''"
      class="filter-select-control"
      v-bind="$attrs"
      @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    >
      <slot />
    </select>
    <PhCaretDown :size="13" class="filter-select-chevron" aria-hidden="true" />
  </div>
</template>

<style scoped>
/* Compact control for filter bars (32px), distinct from the h-10 CustomSelect
   used in forms. Native <select> on purpose: the OS renders the option list, so
   it can never clip inside a scroll container and needs no teleport. */
.filter-select-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  color: var(--text-secondary);
}

.filter-select-control {
  height: 32px;
  min-width: 120px;
  padding: 0 26px 0 10px;
  font-size: 0.8125rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background-color: var(--bg-surface);
  color: inherit;
  cursor: pointer;
  appearance: none;
  outline: none;
  transition:
    border-color 0.1s,
    color 0.1s,
    background-color 0.1s;
}

/* Inherits `color` from the wrapper, so the chevron tracks the active/hover
   state instead of being a hardcoded hex in a background-image SVG. */
.filter-select-chevron {
  position: absolute;
  right: 7px;
  pointer-events: none;
  color: inherit;
  opacity: 0.7;
}

.filter-select-wrap:hover {
  color: var(--text-primary);
}

.filter-select-wrap:hover .filter-select-control {
  border-color: var(--border-strong, var(--border));
}

.filter-select-control:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}

.filter-select-wrap.is-active {
  color: var(--accent);
}

.filter-select-wrap.is-active .filter-select-control {
  border-color: var(--accent);
  background-color: var(--accent-bg);
}
</style>

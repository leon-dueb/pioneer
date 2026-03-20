<script setup lang="ts">
defineOptions({ inheritAttrs: false })

defineProps<{
  modelValue?: string | number | null
  error?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()
</script>

<template>
  <select
    :value="modelValue ?? ''"
    @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    :class="[
      'pioneer-select',
      'flex h-9 w-full rounded-md px-3 py-2 pr-8 text-sm appearance-none',
      'bg-[var(--input-bg)] text-text-primary',
      'border transition-colors duration-100',
      error
        ? 'border-danger focus:outline-none focus:ring-2 focus:ring-danger focus:ring-offset-2'
        : 'border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2',
      'disabled:cursor-not-allowed disabled:opacity-50',
    ]"
    v-bind="$attrs"
  >
    <slot />
  </select>
</template>

<style scoped>
.pioneer-select {
  background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b6b6b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
  background-position: right 8px center;
  background-repeat: no-repeat;
  background-size: 16px;
}
</style>

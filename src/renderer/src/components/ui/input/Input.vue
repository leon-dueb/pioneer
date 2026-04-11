<script setup lang="ts">
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  modelValue?: string | number | null
  error?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number | null): void
}>()
</script>

<template>
  <input
    :value="modelValue"
    @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    :class="[
      'flex h-10 w-full rounded-md px-3 py-2 text-sm',
      'bg-[var(--input-bg)] text-text-primary',
      'border transition-colors duration-100',
      error
        ? 'border-danger focus:outline-none focus:ring-2 focus:ring-danger focus:ring-offset-2'
        : 'border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2',
      'placeholder:text-text-muted',
      'disabled:cursor-not-allowed disabled:opacity-50',
      'file:border-0 file:bg-transparent file:text-sm file:font-medium',
    ]"
    v-bind="$attrs"
  />
</template>

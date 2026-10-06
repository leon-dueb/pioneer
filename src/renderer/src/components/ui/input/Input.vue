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
      'flex h-10 w-full rounded-md px-3 py-2 text-small',
      'bg-surface text-ink',
      'border transition-colors duration-100',
      error
        ? 'border-negative focus:outline-none focus:ring-2 focus:ring-negative focus:ring-offset-2'
        : 'border-line-control focus:outline-none focus:ring-2 focus:ring-focus-ring focus:ring-offset-2',
      'placeholder:text-ink-3',
      'disabled:cursor-not-allowed disabled:opacity-50',
      'file:border-0 file:bg-transparent file:text-small file:font-medium'
    ]"
    v-bind="$attrs"
  />
</template>

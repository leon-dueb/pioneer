<script setup lang="ts">
defineOptions({ inheritAttrs: false })

defineProps<{
  modelValue?: string | null
  error?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()
</script>

<template>
  <textarea
    :value="modelValue ?? ''"
    @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    :class="[
      'flex w-full rounded-md px-3 py-2 text-small',
      'bg-surface text-ink',
      'border transition-colors duration-100',
      error
        ? 'border-negative focus:outline-none focus:ring-2 focus:ring-negative focus:ring-offset-2'
        : 'border-line-control focus:outline-none focus:ring-2 focus:ring-focus-ring focus:ring-offset-2',
      'placeholder:text-ink-3',
      'disabled:cursor-not-allowed disabled:opacity-50',
      'resize-y min-h-[80px] max-h-[200px]'
    ]"
    v-bind="$attrs"
  />
</template>

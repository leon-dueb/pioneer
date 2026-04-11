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
      'flex w-full rounded-md px-3 py-2 text-sm',
      'bg-[var(--input-bg)] text-text-primary',
      'border transition-colors duration-100',
      error
        ? 'border-danger focus:outline-none focus:ring-2 focus:ring-danger focus:ring-offset-2'
        : 'border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2',
      'placeholder:text-text-muted',
      'disabled:cursor-not-allowed disabled:opacity-50',
      'resize-y min-h-[80px] max-h-[200px]',
    ]"
    v-bind="$attrs"
  />
</template>

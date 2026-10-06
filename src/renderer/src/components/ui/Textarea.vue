<script setup lang="ts">
import { computed } from 'vue'
import { useField } from './field'

const props = defineProps<{
  modelValue?: string | null
  error?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const field = useField()
const fieldId = field?.claimId()
const invalid = computed(() => props.error || !!field?.invalid.value)
</script>

<template>
  <textarea
    :id="fieldId"
    :value="modelValue ?? ''"
    class="block max-h-50 min-h-20 w-full resize-y rounded-sm border bg-surface px-3 py-1.5 text-body text-ink transition-colors duration-hover ease-out disabled:cursor-not-allowed disabled:opacity-45"
    :class="invalid ? 'border-negative' : 'border-line-control'"
    :aria-describedby="field?.describedBy.value"
    :aria-invalid="invalid || undefined"
    :aria-required="field?.required.value || undefined"
    @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
  />
</template>

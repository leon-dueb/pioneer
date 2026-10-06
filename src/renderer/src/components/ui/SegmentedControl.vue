<script setup lang="ts" generic="T extends string | number">
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { useField } from './field'

defineProps<{
  /** `count` shows a live tally after the label, e.g. "Überfällig 2". */
  options: { value: T; label: string; count?: number }[]
  disabled?: boolean
  /** Stretch across the available width, options sharing it equally. */
  fill?: boolean
}>()

const model = defineModel<T>({ required: true })

// Inside a Field the field's label names the group.
const field = useField()
</script>

<template>
  <RadioGroupRoot
    v-model="model"
    :disabled="disabled"
    orientation="horizontal"
    :aria-labelledby="field?.labelId"
    :aria-describedby="field?.describedBy.value"
    class="h-control gap-0.5 rounded-sm border border-line-control bg-surface p-0.5"
    :class="[fill ? 'flex w-full' : 'inline-flex', disabled && 'cursor-not-allowed opacity-45']"
  >
    <RadioGroupItem
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      class="h-full whitespace-nowrap rounded-xs px-3 text-small text-ink-2 transition-colors duration-hover ease-out enabled:hover:bg-hover enabled:hover:text-ink data-[state=checked]:bg-pressed data-[state=checked]:text-ink enabled:data-[state=checked]:hover:bg-pressed"
      :class="fill && 'flex-1'"
    >
      {{ option.label }}
      <span v-if="option.count !== undefined" class="ml-1 text-ink-3 tabular">{{
        option.count
      }}</span>
    </RadioGroupItem>
  </RadioGroupRoot>
</template>

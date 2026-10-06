<script setup lang="ts">
import { TabsList, TabsRoot, TabsTrigger } from 'reka-ui'

export interface Tab {
  id: string
  label: string
  disabled?: boolean
}

defineProps<{
  modelValue: string
  tabs: Tab[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', id: string): void
}>()
</script>

<template>
  <TabsRoot
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', String($event))"
  >
    <TabsList class="flex gap-6 border-b border-line-subtle">
      <TabsTrigger
        v-for="tab in tabs"
        :key="tab.id"
        :value="tab.id"
        :disabled="tab.disabled"
        class="-mb-px shrink-0 border-b-2 border-transparent py-2 text-body whitespace-nowrap text-ink-2 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:text-ink-3 disabled:hover:text-ink-3 data-[state=active]:border-ink data-[state=active]:text-ink"
      >
        {{ tab.label }}
      </TabsTrigger>
    </TabsList>
  </TabsRoot>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface StepItem {
  id: string
  label: string
}

const props = defineProps<{
  steps: StepItem[]
  currentIndex: number
  maxReachableIndex?: number
}>()

const emit = defineEmits<{
  (e: 'go-to', index: number): void
}>()

const reachableIndex = computed(() => {
  if (typeof props.maxReachableIndex === 'number') return props.maxReachableIndex
  return props.currentIndex
})

const canGoTo = (index: number): boolean => index <= reachableIndex.value

const stepState = (index: number): 'complete' | 'active' | 'upcoming' => {
  if (index < props.currentIndex) return 'complete'
  if (index === props.currentIndex) return 'active'
  return 'upcoming'
}
</script>

<template>
  <ol class="w-full flex items-start">
    <li
      v-for="(step, index) in steps"
      :key="step.id"
      class="relative flex-1 min-w-0"
    >
      <div class="flex items-center">
        <button
          type="button"
          class="relative z-10 h-11 w-11 rounded-full border-2 text-xl font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed"
          :class="{
            'border-accent bg-accent text-white': stepState(index) === 'active',
            'border-accent bg-accent-bg text-accent': stepState(index) === 'complete',
            'border-border-strong bg-bg-surface text-text-muted': stepState(index) === 'upcoming',
          }"
          :disabled="!canGoTo(index)"
          @click="emit('go-to', index)"
        >
          {{ index + 1 }}
        </button>

        <div
          v-if="index < steps.length - 1"
          class="mx-4 h-1 flex-1 rounded-full"
          :class="index < props.currentIndex ? 'bg-accent' : 'bg-border-subtle'"
        />
      </div>

      <div class="mt-3 pr-4">
        <p
          class="text-[14px] font-medium leading-tight"
          :class="stepState(index) === 'active' ? 'text-text-primary' : 'text-text-muted'"
        >
          {{ step.label }}
        </p>
      </div>
    </li>
  </ol>
</template>

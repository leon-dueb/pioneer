<script setup lang="ts">
import { ref } from 'vue'
import { CheckboxIndicator, CheckboxRoot } from 'reka-ui'

defineProps<{
  disabled?: boolean
}>()

const model = defineModel<boolean>({ default: false })

// The pop only plays after the user ticked the box, never when it mounts checked.
const touched = ref(false)

function update(value: boolean | 'indeterminate'): void {
  touched.value = true
  model.value = value === true
}
</script>

<template>
  <label
    class="checkbox inline-flex items-start gap-2 text-small"
    :class="disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'"
  >
    <CheckboxRoot
      :model-value="model"
      :disabled="disabled"
      :data-touched="touched || undefined"
      class="box mt-px flex size-4 shrink-0 items-center justify-center rounded-xs border border-line-control bg-surface transition-colors duration-hover ease-out data-[state=checked]:border-ink data-[state=checked]:bg-ink"
      @update:model-value="update"
    >
      <CheckboxIndicator force-mount class="flex text-canvas">
        <svg viewBox="0 0 12 12" class="size-3" fill="none" aria-hidden="true">
          <path
            class="tick"
            d="M2.5 6.5l2.25 2.25L9.5 3.5"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            pathLength="1"
          />
        </svg>
      </CheckboxIndicator>
    </CheckboxRoot>
    <span v-if="$slots.default"><slot /></span>
  </label>
</template>

<style scoped>
.tick {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset var(--duration-reveal) var(--ease-travel);
}

[data-state='checked'] .tick {
  stroke-dashoffset: 0;
}

.checkbox :deep(.box[data-touched][data-state='checked']) {
  animation: checkbox-pop var(--duration-reveal) var(--ease-travel);
}

@keyframes checkbox-pop {
  50% {
    transform: scale(1.08);
  }
}
</style>

<script setup lang="ts">
import { PhArrowLeft } from '@phosphor-icons/vue'
import Button from './ui/button/Button.vue'
import Icon from './ui/Icon.vue'

const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    backLabel?: string
    showBack?: boolean
  }>(),
  {
    subtitle: '',
    backLabel: 'Zurueck',
    showBack: false,
  }
)

const emit = defineEmits<{
  (e: 'back'): void
}>()
</script>

<template>
  <div class="flex items-start justify-between gap-4">
    <div class="flex items-start gap-3">
      <Button
        v-if="props.showBack"
        variant="secondary"
        size="sm"
        class="mt-0.5"
        @click="emit('back')"
      >
        <Icon :icon="PhArrowLeft" :size="16" aria-hidden="true" />
        {{ props.backLabel }}
      </Button>

      <div>
        <h1 class="text-2xl font-bold text-text-primary">{{ props.title }}</h1>
        <p v-if="props.subtitle" class="text-sm text-text-secondary mt-1">{{ props.subtitle }}</p>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>

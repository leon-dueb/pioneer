<script setup lang="ts">
import { PhArrowLeft } from '@phosphor-icons/vue'
import Button from './ui/button/Button.vue'
import Icon from './ui/Icon.vue'

const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    eyebrow?: string
    backLabel?: string
    showBack?: boolean
  }>(),
  {
    subtitle: '',
    eyebrow: '',
    backLabel: 'Zurück',
    showBack: false
  }
)

const emit = defineEmits<{
  (e: 'back'): void
}>()
</script>

<template>
  <header
    class="app-drag flex flex-col gap-4 border-b border-border-subtle pb-5 md:flex-row md:items-start md:justify-between"
  >
    <div class="flex items-start gap-3">
      <Button
        v-if="props.showBack"
        variant="secondary"
        size="sm"
        class="app-no-drag mt-0.5"
        @click="emit('back')"
      >
        <Icon :icon="PhArrowLeft" :size="16" aria-hidden="true" />
        {{ props.backLabel }}
      </Button>

      <div>
        <p
          v-if="props.eyebrow"
          class="ui-noselect text-xs font-semibold uppercase tracking-wide text-text-muted mb-0.5"
        >
          {{ props.eyebrow }}
        </p>
        <h1 class="ui-page-title text-text-primary">{{ props.title }}</h1>
        <p v-if="props.subtitle" class="text-sm text-text-secondary mt-0.5">{{ props.subtitle }}</p>
      </div>
    </div>

    <div class="app-no-drag flex items-center gap-2 md:justify-end">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.app-drag {
  -webkit-app-region: drag;
}

.app-no-drag {
  -webkit-app-region: no-drag;
}
</style>

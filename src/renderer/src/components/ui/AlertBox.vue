<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    tone?: 'info' | 'success' | 'warning' | 'danger'
    title?: string
  }>(),
  {
    tone: 'info',
    title: ''
  }
)

const toneClasses: Record<string, string> = {
  info: 'border-info/35 bg-info-bg text-text-primary',
  success: 'border-success/35 bg-success-bg text-text-primary',
  warning: 'border-warning/35 bg-warning-bg text-text-primary',
  danger: 'border-danger/35 bg-danger-bg text-text-primary',
}
</script>

<template>
  <div :class="['ui-card rounded-xl border px-3.5 py-3', toneClasses[props.tone]]" role="note">
    <p v-if="title" class="ui-label text-sm">{{ title }}</p>
    <div class="text-sm text-text-secondary" :class="title ? 'mt-1' : ''">
      <slot />
    </div>
  </div>
</template>

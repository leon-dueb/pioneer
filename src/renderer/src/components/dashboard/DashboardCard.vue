<script setup lang="ts">
import { computed, type Component } from 'vue'
import Icon from '../ui/Icon.vue'

const props = withDefaults(
  defineProps<{
    title: string
    value: string | number
    subtitle?: string
    tone?: 'income' | 'expense' | 'pending' | 'overdue' | 'neutral'
    icon?: Component | null
  }>(),
  {
    subtitle: '',
    tone: 'neutral',
    icon: null,
  }
)

const toneClasses = computed(() => {
  switch (props.tone) {
    case 'income':
      return {
        wrapper: 'border-dashboard-income-ring bg-dashboard-income-bg',
        value: 'text-dashboard-income',
        icon: 'text-dashboard-income',
      }
    case 'expense':
      return {
        wrapper: 'border-dashboard-expense-ring bg-dashboard-expense-bg',
        value: 'text-dashboard-expense',
        icon: 'text-dashboard-expense',
      }
    case 'pending':
      return {
        wrapper: 'border-dashboard-pending-ring bg-dashboard-pending-bg',
        value: 'text-dashboard-pending',
        icon: 'text-dashboard-pending',
      }
    case 'overdue':
      return {
        wrapper: 'border-dashboard-overdue-ring bg-dashboard-overdue-bg',
        value: 'text-dashboard-overdue',
        icon: 'text-dashboard-overdue',
      }
    default:
      return {
        wrapper: 'border-border-subtle bg-bg-surface',
        value: 'text-text-primary',
        icon: 'text-text-muted',
      }
  }
})
</script>

<template>
  <div class="rounded-lg border p-5" :class="toneClasses.wrapper">
    <div class="flex items-center justify-between mb-3">
      <span class="text-sm font-medium text-text-secondary">{{ props.title }}</span>
      <Icon v-if="props.icon" :icon="props.icon" :size="20" :class="toneClasses.icon" aria-hidden="true" />
    </div>
    <p class="text-2xl font-semibold tabular-nums" :class="toneClasses.value">{{ props.value }}</p>
    <p v-if="props.subtitle" class="text-sm text-text-secondary mt-1 tabular-nums">{{ props.subtitle }}</p>
    <slot />
  </div>
</template>

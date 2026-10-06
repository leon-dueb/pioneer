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
    icon: null
  }
)

const toneClasses = computed(() => {
  switch (props.tone) {
    case 'income':
      return {
        wrapper:
          'border-dashboard-income-ring bg-dashboard-income-bg border-l-4 border-l-dashboard-income',
        value: 'text-dashboard-income',
        icon: 'text-dashboard-income',
        overlay: 'from-dashboard-income/15'
      }
    case 'expense':
      return {
        wrapper:
          'border-dashboard-expense-ring bg-dashboard-expense-bg border-l-4 border-l-dashboard-expense',
        value: 'text-dashboard-expense',
        icon: 'text-dashboard-expense',
        overlay: 'from-dashboard-expense/15'
      }
    case 'pending':
      return {
        wrapper:
          'border-dashboard-pending-ring bg-dashboard-pending-bg border-l-4 border-l-dashboard-pending',
        value: 'text-dashboard-pending',
        icon: 'text-dashboard-pending',
        overlay: 'from-dashboard-pending/15'
      }
    case 'overdue':
      return {
        wrapper:
          'border-dashboard-overdue-ring bg-dashboard-overdue-bg border-l-4 border-l-dashboard-overdue',
        value: 'text-dashboard-overdue',
        icon: 'text-dashboard-overdue',
        overlay: 'from-dashboard-overdue/15'
      }
    default:
      return {
        wrapper: 'border-border-subtle bg-bg-surface border-l-4 border-l-border-strong',
        value: 'text-text-primary',
        icon: 'text-text-muted',
        overlay: 'from-text-primary/5'
      }
  }
})
</script>

<template>
  <div class="relative overflow-hidden rounded-lg border p-6" :class="toneClasses.wrapper">
    <div
      class="pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent"
      :class="toneClasses.overlay"
    />
    <div class="relative flex items-center justify-between mb-3">
      <span class="text-sm font-medium text-text-secondary">{{ props.title }}</span>
      <Icon
        v-if="props.icon"
        :icon="props.icon"
        :size="20"
        :class="toneClasses.icon"
        aria-hidden="true"
      />
    </div>
    <p class="relative text-4xl font-bold tabular-nums" :class="toneClasses.value">
      {{ props.value }}
    </p>
    <p v-if="props.subtitle" class="relative text-sm text-text-secondary mt-1 tabular-nums">
      {{ props.subtitle }}
    </p>
    <div class="relative">
      <slot />
    </div>
  </div>
</template>

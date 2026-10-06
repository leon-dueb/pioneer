<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatCurrencyWhole } from '../../lib/formatters'

const props = defineProps<{
  value: number
}>()

const animationKey = ref(0)
const roundedValue = computed(() => Math.round(props.value))
const formattedValue = computed(() => formatCurrencyWhole(roundedValue.value))
const amountPart = computed(() => formattedValue.value.replace(/^CHF\s?/, ''))

watch(
  () => roundedValue.value,
  (next, prev) => {
    if (next === prev) return
    animationKey.value += 1
  }
)
</script>

<template>
  <span class="rolling-currency" aria-live="polite">
    <span class="currency-prefix">CHF</span>
    <Transition name="kpi-slide" mode="out-in">
      <span :key="animationKey" class="rolling-value">{{ amountPart }}</span>
    </Transition>
  </span>
</template>

<style scoped>
.rolling-currency {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  min-height: 1.35em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.currency-prefix {
  font-size: 0.58em;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--text-secondary);
}

.rolling-value {
  display: inline-block;
}

.kpi-slide-enter-active,
.kpi-slide-leave-active {
  transition:
    transform 200ms cubic-bezier(0.25, 1, 0.5, 1),
    opacity 200ms ease;
}

.kpi-slide-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.kpi-slide-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}
</style>

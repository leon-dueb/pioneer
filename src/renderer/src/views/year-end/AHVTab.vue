<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatCurrency } from '../../lib/formatters'

const props = defineProps<{
  formularGewinn: number
}>()

const round2 = (v: number) => Math.round(v * 100) / 100

const ahvProfitInput = ref<number | null>(null)

const effectiveAhvProfit = computed(() => {
  if (ahvProfitInput.value === null || Number.isNaN(ahvProfitInput.value)) {
    return props.formularGewinn
  }
  return ahvProfitInput.value
})

const ahvRate = computed(() => {
  const income = effectiveAhvProfit.value
  if (income <= 10100) return 0
  if (income > 60500) return 0.1
  const minRate = 0.05371
  const maxRate = 0.1
  const progress = (income - 10101) / (60500 - 10101)
  return minRate + (maxRate - minRate) * progress
})

const ahvContribution = computed(() => {
  const income = effectiveAhvProfit.value
  if (income <= 10100) return 530
  return round2(income * ahvRate.value)
})

const fakContribution = computed(() => round2(effectiveAhvProfit.value * 0.013))

const ahvEstimatedTotal = computed(() => round2(ahvContribution.value + fakContribution.value))
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-base font-semibold text-text-primary">AHV-Kalkulator</h2>
      <p class="text-sm text-text-secondary mt-0.5">Provisorische Schätzung auf Basis Gewinn aus Tab 6</p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="flex flex-col gap-1.5">
        <label class="text-sm font-medium text-text-primary">Gewinn (optional überschreiben)</label>
        <input
          v-model.number="ahvProfitInput"
          type="number"
          step="1"
          placeholder="Wenn leer: Gewinn aus Tab 6"
          class="h-9 w-full rounded-md px-3 py-2 text-sm bg-[var(--input-bg)] text-text-primary border border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 transition-colors placeholder:text-text-muted font-mono tabular-nums"
        />
      </div>
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-sm text-text-secondary">Verwendeter Gewinn</p>
        <p class="text-lg font-semibold mt-1 font-mono tabular-nums text-text-primary">
          {{ formatCurrency(effectiveAhvProfit) }}
        </p>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">AHV-Beitrag</p>
        <p class="text-lg font-semibold mt-1 font-mono tabular-nums text-text-primary">{{ formatCurrency(ahvContribution) }}</p>
        <p class="text-xs text-text-muted mt-1">Satz: {{ (ahvRate * 100).toFixed(3) }}%</p>
      </div>
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">FAK Thurgau (1.30%)</p>
        <p class="text-lg font-semibold mt-1 font-mono tabular-nums text-text-primary">{{ formatCurrency(fakContribution) }}</p>
      </div>
      <div class="bg-success-bg border border-success/30 rounded-lg p-4">
        <p class="text-xs text-success">Total (ohne Verwaltungskosten)</p>
        <p class="text-lg font-bold mt-1 font-mono tabular-nums text-success">{{ formatCurrency(ahvEstimatedTotal) }}</p>
      </div>
    </div>

    <div class="rounded-lg border border-warning/30 bg-warning-bg p-4 text-sm text-warning">
      Provisorisch. Massgebend ist der Bescheid der Ausgleichskasse. Verwaltungskosten liegen je nach Kasse typischerweise bei ca. 3–5% auf dem AHV-Beitrag.
    </div>
  </div>
</template>

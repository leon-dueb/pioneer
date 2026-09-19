<script setup lang="ts">
// Task 11 (Pioneer refinement): previously hand-computed AHV (hardcoded
// sliding-scale rate table) and FAK (hardcoded 1.3%) independently in the
// renderer — exactly the kind of duplicate calculation the plan requires
// replacing. Now a pure display of `YearEndReport.secondaryEstimates`
// (src/main/services/reports.ts / src/main/lib/ahv-rates.ts), which already
// uses year-specific verified rate tables and the user's own configured FAK
// rate (Settings → Buchhaltung), and honestly returns `available: false`
// with a reason instead of a guessed number for an unverified year or an
// unconfigured/disabled FAK. This component never invents a figure when
// `available` is false — see the design spec's "keep AHV estimates
// secondary and explicitly approximate" / "Hide AHV under secondary
// estimate details".
import { computed } from 'vue'
import type { AhvSelfEmployedEstimate, FakEstimate } from '../../../../shared/contracts'
import { formatCurrency } from '../../lib/formatters'

const props = defineProps<{
  ahv: AhvSelfEmployedEstimate
  fak: FakEstimate
}>()

const ahvTotal = computed(() => (props.ahv.available ? props.ahv.contribution : null))
const fakTotal = computed(() => (props.fak.available ? props.fak.contribution : null))
const combinedTotal = computed(() => {
  if (ahvTotal.value === null && fakTotal.value === null) return null
  return (ahvTotal.value ?? 0) + (fakTotal.value ?? 0)
})
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-base font-semibold text-text-primary">Sekundäre Schätzungen (AHV / FAK)</h2>
      <p class="text-sm text-text-secondary mt-0.5">
        Ausdrücklich approximativ — nicht Teil von Formular 14. Massgebend ist stets der Bescheid
        der Ausgleichskasse.
      </p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">AHV-Beitrag (Selbständige)</p>
        <p
          v-if="ahv.available"
          class="text-lg font-semibold mt-1 font-mono tabular-nums text-text-primary"
        >
          {{ formatCurrency(ahv.contribution) }}
        </p>
        <p v-else class="mt-1 text-sm text-warning">{{ ahv.reason }}</p>
        <p v-if="ahv.available" class="text-xs text-text-muted mt-1">
          Satz: {{ (ahv.rate * 100).toFixed(3) }}%<span v-if="ahv.atMinimum">
            (Minimalbeitrag)</span
          >
        </p>
      </div>

      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">FAK Thurgau</p>
        <p
          v-if="fak.available"
          class="text-lg font-semibold mt-1 font-mono tabular-nums text-text-primary"
        >
          {{ formatCurrency(fak.contribution) }}
        </p>
        <p v-else class="mt-1 text-sm text-warning">{{ fak.reason }}</p>
        <p v-if="fak.available" class="text-xs text-text-muted mt-1">
          Satz: {{ fak.rate.toFixed(2) }}%
        </p>
        <p v-else class="text-xs text-text-muted mt-1">
          Einstellbar unter Einstellungen → Buchhaltung.
        </p>
      </div>
    </div>

    <div
      v-if="combinedTotal !== null"
      class="rounded-lg border border-success/30 bg-success-bg p-4 flex items-center justify-between"
    >
      <span class="text-sm font-semibold text-success"
        >Geschätztes Total (ohne Verwaltungskosten)</span
      >
      <span class="text-lg font-bold text-success font-mono tabular-nums">{{
        formatCurrency(combinedTotal)
      }}</span>
    </div>

    <div class="rounded-lg border border-warning/30 bg-warning-bg p-4 text-sm text-warning">
      Provisorisch und sekundär. Verwaltungskosten liegen je nach Kasse typischerweise bei ca. 3–5%
      auf dem AHV-Beitrag und sind hier nicht enthalten.
    </div>
  </div>
</template>

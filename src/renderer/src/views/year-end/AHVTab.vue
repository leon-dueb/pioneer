<script setup lang="ts">
// Displays YearEndReport.secondaryEstimates as they come; when an estimate is not available
// (unverified year, FAK not configured) it shows the reason instead of a guessed number.
import { computed } from 'vue'
import type { AhvSelfEmployedEstimate, FakEstimate } from '../../../../shared/contracts'
import FigureRow from './FigureRow.vue'

const props = defineProps<{
  ahv: AhvSelfEmployedEstimate
  fak: FakEstimate
}>()

const combinedTotal = computed(() => {
  if (!props.ahv.available && !props.fak.available) return null
  return (
    (props.ahv.available ? props.ahv.contribution : 0) +
    (props.fak.available ? props.fak.contribution : 0)
  )
})

const ahvRate = computed(() =>
  props.ahv.available ? `${(props.ahv.rate * 100).toFixed(3)} %` : ''
)
</script>

<template>
  <section class="flex max-w-measure flex-col gap-4">
    <p class="text-small text-ink-2">
      Eine grobe Schätzung, nicht Teil von Formular 14. Massgebend ist die Verfügung deiner
      Ausgleichskasse.
    </p>

    <div>
      <FigureRow
        v-if="ahv.available"
        :label="`AHV-Beitrag Selbständige, Satz ${ahvRate}${ahv.atMinimum ? ' (Minimalbeitrag)' : ''}`"
        :amount="ahv.contribution"
      />
      <div
        v-else
        class="flex min-h-row items-center justify-between gap-4 border-b border-line-subtle"
      >
        <span class="text-small text-ink-2">AHV-Beitrag Selbständige</span>
        <span class="text-small text-ink-3">{{ ahv.reason }}</span>
      </div>

      <FigureRow
        v-if="fak.available"
        :label="`FAK Thurgau, Satz ${(fak.rate * 100).toFixed(2)} %`"
        :amount="fak.contribution"
      />
      <div
        v-else
        class="flex min-h-row items-center justify-between gap-4 border-b border-line-subtle"
      >
        <span class="text-small text-ink-2">FAK Thurgau</span>
        <span class="text-small text-ink-3">
          {{ fak.reason }} Einstellbar unter Einstellungen → Buchhaltung.
        </span>
      </div>

      <FigureRow
        v-if="combinedTotal !== null"
        label="Geschätztes Total"
        :amount="combinedTotal"
        total
      />
    </div>

    <p class="text-small text-ink-3">
      Berechnet auf dem Gewinn plus den gebuchten AHV/IV/EO-Beiträgen, wie es die Ausgleichskasse
      tut. Ohne Verwaltungskosten (meist 3 bis 5 % auf den AHV-Beitrag) und ohne Abzug des
      Eigenkapitalzinses.
    </p>
  </section>
</template>

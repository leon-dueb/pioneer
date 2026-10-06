<script setup lang="ts">
import StatusPill from '../../components/ui/StatusPill.vue'
import { formatCurrency } from '../../lib/formatters'

defineProps<{
  incomeTotal: number
  isFinalized: boolean
  activeYear: number
}>()
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-body font-semibold text-ink">Einnahmen</h2>
      <p class="text-small text-ink-2 mt-0.5">Summe aller Einnahmen im Jahr {{ activeYear }}</p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-small text-ink-2">Einnahmen Total</p>
        <p class="text-title font-semibold text-positive mt-1 font-mono tabular-nums">
          {{ formatCurrency(incomeTotal) }}
        </p>
      </div>

      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-small text-ink-2">Finalisierungsstatus</p>
        <div class="mt-2">
          <StatusPill :variant="isFinalized ? 'positive' : 'caution'">
            {{ isFinalized ? 'Finalisiert' : 'Offen (bearbeitbar)' }}
          </StatusPill>
        </div>
      </div>
    </div>
  </div>
</template>

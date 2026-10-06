<script setup lang="ts">
import Badge from '../../components/ui/Badge.vue'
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
      <h2 class="text-base font-semibold text-text-primary">Einnahmen</h2>
      <p class="text-sm text-text-secondary mt-0.5">
        Summe aller Einnahmen im Jahr {{ activeYear }}
      </p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-sm text-text-secondary">Einnahmen Total</p>
        <p class="text-2xl font-bold text-success mt-1 font-mono tabular-nums">
          {{ formatCurrency(incomeTotal) }}
        </p>
      </div>

      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-sm text-text-secondary">Finalisierungsstatus</p>
        <div class="mt-2">
          <Badge :variant="isFinalized ? 'success' : 'warning'">
            {{ isFinalized ? 'Finalisiert' : 'Offen (bearbeitbar)' }}
          </Badge>
        </div>
      </div>
    </div>
  </div>
</template>

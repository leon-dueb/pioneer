<script setup lang="ts">
import { formatCurrency } from '../../lib/formatters'

defineProps<{
  privateDepositsExplicit: number
  privateDepositsImplicit: number
  privateWithdrawals: number
  privateNetMovement: number
}>()
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-base font-semibold text-text-primary">Privatkonto</h2>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">Privateinlagen (explizit)</p>
        <p class="text-lg font-semibold mt-1 text-success font-mono tabular-nums">
          {{ formatCurrency(privateDepositsExplicit) }}
        </p>
      </div>
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">Privateinlagen (implizit)</p>
        <p class="text-lg font-semibold mt-1 text-success font-mono tabular-nums">
          {{ formatCurrency(privateDepositsImplicit) }}
        </p>
      </div>
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">Privatentnahmen</p>
        <p class="text-lg font-semibold mt-1 text-danger font-mono tabular-nums">
          {{ formatCurrency(privateWithdrawals) }}
        </p>
      </div>
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">Netto-Bewegung</p>
        <p
          class="text-lg font-semibold mt-1 font-mono tabular-nums"
          :class="privateNetMovement >= 0 ? 'text-success' : 'text-danger'"
        >
          {{ formatCurrency(privateNetMovement) }}
        </p>
      </div>
    </div>
  </div>
</template>

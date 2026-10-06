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
      <h2 class="text-body font-semibold text-ink">Privatkonto</h2>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-label text-ink-2">Privateinlagen (explizit)</p>
        <p class="text-heading font-semibold mt-1 text-positive font-mono tabular-nums">
          {{ formatCurrency(privateDepositsExplicit) }}
        </p>
      </div>
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-label text-ink-2">Privateinlagen (implizit)</p>
        <p class="text-heading font-semibold mt-1 text-positive font-mono tabular-nums">
          {{ formatCurrency(privateDepositsImplicit) }}
        </p>
      </div>
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-label text-ink-2">Privatentnahmen</p>
        <p class="text-heading font-semibold mt-1 text-negative font-mono tabular-nums">
          {{ formatCurrency(privateWithdrawals) }}
        </p>
      </div>
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-label text-ink-2">Netto-Bewegung</p>
        <p
          class="text-heading font-semibold mt-1 font-mono tabular-nums"
          :class="privateNetMovement >= 0 ? 'text-positive' : 'text-negative'"
        >
          {{ formatCurrency(privateNetMovement) }}
        </p>
      </div>
    </div>
  </div>
</template>

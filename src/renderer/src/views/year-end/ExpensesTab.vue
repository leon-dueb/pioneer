<script setup lang="ts">
import { formatCurrency } from '../../lib/formatters'

export type CategoryBreakdownRow = {
  category: string
  grossDeductible: number
  effectiveDeductible: number
  privateShare: number
  nonDeductible: number
}

defineProps<{
  deductibleExpensesGross: number
  deductibleExpensesEffective: number
  privateShareExpenses: number
  nonDeductibleExpenses: number
  categoryBreakdown: CategoryBreakdownRow[]
}>()
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-base font-semibold text-text-primary">Ausgaben</h2>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">Abzugsfähig brutto</p>
        <p class="text-lg font-semibold mt-1 text-text-primary font-mono tabular-nums">
          {{ formatCurrency(deductibleExpensesGross) }}
        </p>
      </div>
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">Abzugsfähig effektiv</p>
        <p class="text-lg font-semibold mt-1 text-success font-mono tabular-nums">
          {{ formatCurrency(deductibleExpensesEffective) }}
        </p>
      </div>
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">Privatanteil</p>
        <p class="text-lg font-semibold mt-1 text-warning font-mono tabular-nums">
          {{ formatCurrency(privateShareExpenses) }}
        </p>
      </div>
      <div class="bg-bg-surface border border-border rounded-lg p-4">
        <p class="text-xs text-text-secondary">Nicht abzugsfähig</p>
        <p class="text-lg font-semibold mt-1 text-danger font-mono tabular-nums">
          {{ formatCurrency(nonDeductibleExpenses) }}
        </p>
      </div>
    </div>

    <div class="overflow-x-auto rounded-lg border border-border">
      <table class="w-full text-sm border-collapse">
        <thead>
          <tr class="bg-bg-surface">
            <th
              class="text-left px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Kategorie
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Brutto
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Effektiv
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Privatanteil
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Nicht abzugsfähig
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in categoryBreakdown"
            :key="row.category"
            class="border-b border-border-subtle hover:bg-bg-hover transition-colors duration-100"
          >
            <td class="px-3 py-2.5 text-text-primary">{{ row.category }}</td>
            <td class="px-3 py-2.5 text-right text-text-primary font-mono tabular-nums">
              {{ formatCurrency(row.grossDeductible) }}
            </td>
            <td class="px-3 py-2.5 text-right text-success font-mono tabular-nums">
              {{ formatCurrency(row.effectiveDeductible) }}
            </td>
            <td class="px-3 py-2.5 text-right text-warning font-mono tabular-nums">
              {{ formatCurrency(row.privateShare) }}
            </td>
            <td class="px-3 py-2.5 text-right text-danger font-mono tabular-nums">
              {{ formatCurrency(row.nonDeductible) }}
            </td>
          </tr>
          <tr v-if="categoryBreakdown.length === 0">
            <td colspan="5" class="px-3 py-8 text-center text-text-muted text-sm">
              Keine Ausgaben erfasst.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

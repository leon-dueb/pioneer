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
      <h2 class="text-body font-semibold text-ink">Ausgaben</h2>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-label text-ink-2">Abzugsfähig brutto</p>
        <p class="text-heading font-semibold mt-1 text-ink font-mono tabular-nums">
          {{ formatCurrency(deductibleExpensesGross) }}
        </p>
      </div>
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-label text-ink-2">Abzugsfähig effektiv</p>
        <p class="text-heading font-semibold mt-1 text-positive font-mono tabular-nums">
          {{ formatCurrency(deductibleExpensesEffective) }}
        </p>
      </div>
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-label text-ink-2">Privatanteil</p>
        <p class="text-heading font-semibold mt-1 text-caution font-mono tabular-nums">
          {{ formatCurrency(privateShareExpenses) }}
        </p>
      </div>
      <div class="bg-surface border border-line rounded-md p-4">
        <p class="text-label text-ink-2">Nicht abzugsfähig</p>
        <p class="text-heading font-semibold mt-1 text-negative font-mono tabular-nums">
          {{ formatCurrency(nonDeductibleExpenses) }}
        </p>
      </div>
    </div>

    <div class="overflow-x-auto rounded-md border border-line">
      <table class="w-full text-small border-collapse">
        <thead>
          <tr class="bg-surface">
            <th
              class="text-left px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Kategorie
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Brutto
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Effektiv
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Privatanteil
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Nicht abzugsfähig
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in categoryBreakdown"
            :key="row.category"
            class="border-b border-line-subtle hover:bg-hover transition-colors duration-100"
          >
            <td class="px-3 py-2.5 text-ink">{{ row.category }}</td>
            <td class="px-3 py-2.5 text-right text-ink font-mono tabular-nums">
              {{ formatCurrency(row.grossDeductible) }}
            </td>
            <td class="px-3 py-2.5 text-right text-positive font-mono tabular-nums">
              {{ formatCurrency(row.effectiveDeductible) }}
            </td>
            <td class="px-3 py-2.5 text-right text-caution font-mono tabular-nums">
              {{ formatCurrency(row.privateShare) }}
            </td>
            <td class="px-3 py-2.5 text-right text-negative font-mono tabular-nums">
              {{ formatCurrency(row.nonDeductible) }}
            </td>
          </tr>
          <tr v-if="categoryBreakdown.length === 0">
            <td colspan="5" class="px-3 py-8 text-center text-ink-3 text-small">
              Keine Ausgaben erfasst.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

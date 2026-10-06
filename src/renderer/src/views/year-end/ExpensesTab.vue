<script setup lang="ts">
import { computed } from 'vue'
import { formatAmount } from '../../lib/formatters'
import FigureRow from './FigureRow.vue'

export type CategoryBreakdownRow = {
  category: string
  grossDeductible: number
  effectiveDeductible: number
  privateShare: number
  nonDeductible: number
}

const props = defineProps<{
  deductibleExpensesGross: number
  deductibleExpensesEffective: number
  privateShareExpenses: number
  nonDeductibleExpenses: number
  categoryBreakdown: CategoryBreakdownRow[]
}>()

const columnTotals = computed(() =>
  props.categoryBreakdown.reduce(
    (sum, row) => ({
      grossDeductible: sum.grossDeductible + row.grossDeductible,
      effectiveDeductible: sum.effectiveDeductible + row.effectiveDeductible,
      privateShare: sum.privateShare + row.privateShare,
      nonDeductible: sum.nonDeductible + row.nonDeductible
    }),
    { grossDeductible: 0, effectiveDeductible: 0, privateShare: 0, nonDeductible: 0 }
  )
)

const columns = [
  { key: 'grossDeductible', label: 'Brutto CHF' },
  { key: 'effectiveDeductible', label: 'Effektiv CHF' },
  { key: 'privateShare', label: 'Privatanteil CHF' },
  { key: 'nonDeductible', label: 'Nicht abzugsfähig CHF' }
] as const
</script>

<template>
  <section class="flex flex-col gap-6">
    <div class="max-w-measure">
      <FigureRow label="Abzugsfähig brutto" :amount="deductibleExpensesGross" />
      <FigureRow label="− Privatanteil" :amount="privateShareExpenses" />
      <FigureRow label="Abzugsfähig effektiv" :amount="deductibleExpensesEffective" total />
      <p class="mt-3 text-small text-ink-2">
        Nicht abzugsfähig und darum oben nicht enthalten:
        <span class="whitespace-nowrap text-ink tabular">
          CHF {{ formatAmount(nonDeductibleExpenses) }}
        </span>
      </p>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-small">
        <thead>
          <tr class="h-row border-b border-line text-label text-ink-3">
            <th class="px-3 text-left font-medium">Kategorie</th>
            <th v-for="column in columns" :key="column.key" class="px-3 text-right font-medium">
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in categoryBreakdown"
            :key="row.category"
            class="h-row border-b border-line-subtle text-ink"
          >
            <td class="px-3">{{ row.category }}</td>
            <td
              v-for="column in columns"
              :key="column.key"
              class="px-3 text-right whitespace-nowrap tabular"
            >
              {{ formatAmount(row[column.key]) }}
            </td>
          </tr>
          <tr v-if="categoryBreakdown.length === 0">
            <td colspan="5" class="px-3 py-8 text-ink-3">
              Für dieses Jahr gibt es keine Ausgaben.
            </td>
          </tr>
        </tbody>
        <tfoot v-if="categoryBreakdown.length > 0">
          <tr class="h-row font-semibold text-ink">
            <td class="px-3">Total</td>
            <td
              v-for="column in columns"
              :key="column.key"
              class="border-b-4 border-double border-ink px-3 text-right whitespace-nowrap tabular"
            >
              {{ formatAmount(columnTotals[column.key]) }}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>

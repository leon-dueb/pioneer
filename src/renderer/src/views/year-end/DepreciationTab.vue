<script setup lang="ts">
import type { AssetWithDepreciation } from '../../../../shared/types'
import { formatCurrency, formatDate } from '../../lib/formatters'

defineProps<{
  depreciationRows: AssetWithDepreciation[]
  depreciationTotal: number
  activeYear: number
}>()
</script>

<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-body font-semibold text-ink">Abschreibungen</h2>
      <p class="text-small text-ink-2 mt-0.5">
        Aktive und verkaufte Anlagen mit Abschreibung für {{ activeYear }}
      </p>
    </div>

    <div class="bg-surface border border-line rounded-md p-4">
      <p class="text-small text-ink-2">Total Abschreibung {{ activeYear }}</p>
      <p class="text-title font-semibold text-signal-text mt-1 font-mono tabular-nums">
        {{ formatCurrency(depreciationTotal) }}
      </p>
    </div>

    <div class="overflow-x-auto rounded-md border border-line">
      <table class="w-full text-small border-collapse">
        <thead>
          <tr class="bg-surface">
            <th
              class="text-left px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Anlage
            </th>
            <th
              class="text-left px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Kaufdatum
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Basis
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              p.a.
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Bisher
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Dieses Jahr
            </th>
            <th
              class="text-right px-3 py-2.5 text-label font-medium text-ink-2 border-b border-line"
            >
              Buchwert
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in depreciationRows"
            :key="row.id"
            class="border-b border-line-subtle hover:bg-hover transition-colors duration-100"
          >
            <td class="px-3 py-2.5 text-ink font-medium">{{ row.name }}</td>
            <td class="px-3 py-2.5 text-ink-2">{{ formatDate(row.purchase_date) }}</td>
            <td class="px-3 py-2.5 text-right text-ink font-mono tabular-nums">
              {{ formatCurrency(row.depreciable_base) }}
            </td>
            <td class="px-3 py-2.5 text-right text-ink font-mono tabular-nums">
              {{ formatCurrency(row.annual_depreciation) }}
            </td>
            <td class="px-3 py-2.5 text-right text-ink-2 font-mono tabular-nums">
              {{ formatCurrency(row.prior_total) }}
            </td>
            <td class="px-3 py-2.5 text-right text-signal-text font-mono tabular-nums">
              {{ formatCurrency(row.this_year_depreciation) }}
            </td>
            <td class="px-3 py-2.5 text-right text-ink font-mono tabular-nums">
              {{ formatCurrency(row.book_value) }}
            </td>
          </tr>
          <tr v-if="depreciationRows.length === 0">
            <td colspan="7" class="px-3 py-8 text-center text-ink-3 text-small">
              Keine Anlagen für dieses Jahr.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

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
      <h2 class="text-base font-semibold text-text-primary">Abschreibungen</h2>
      <p class="text-sm text-text-secondary mt-0.5">
        Aktive und verkaufte Anlagen mit Abschreibung für {{ activeYear }}
      </p>
    </div>

    <div class="bg-bg-surface border border-border rounded-lg p-4">
      <p class="text-sm text-text-secondary">Total Abschreibung {{ activeYear }}</p>
      <p class="text-2xl font-bold text-accent mt-1 font-mono tabular-nums">
        {{ formatCurrency(depreciationTotal) }}
      </p>
    </div>

    <div class="overflow-x-auto rounded-lg border border-border">
      <table class="w-full text-sm border-collapse">
        <thead>
          <tr class="bg-bg-surface">
            <th
              class="text-left px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Anlage
            </th>
            <th
              class="text-left px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Kaufdatum
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Basis
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              p.a.
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Bisher
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Dieses Jahr
            </th>
            <th
              class="text-right px-3 py-2.5 text-xs font-medium text-text-secondary border-b border-border"
            >
              Buchwert
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in depreciationRows"
            :key="row.id"
            class="border-b border-border-subtle hover:bg-bg-hover transition-colors duration-100"
          >
            <td class="px-3 py-2.5 text-text-primary font-medium">{{ row.name }}</td>
            <td class="px-3 py-2.5 text-text-secondary">{{ formatDate(row.purchase_date) }}</td>
            <td class="px-3 py-2.5 text-right text-text-primary font-mono tabular-nums">
              {{ formatCurrency(row.depreciable_base) }}
            </td>
            <td class="px-3 py-2.5 text-right text-text-primary font-mono tabular-nums">
              {{ formatCurrency(row.annual_depreciation) }}
            </td>
            <td class="px-3 py-2.5 text-right text-text-secondary font-mono tabular-nums">
              {{ formatCurrency(row.prior_total) }}
            </td>
            <td class="px-3 py-2.5 text-right text-accent font-mono tabular-nums">
              {{ formatCurrency(row.this_year_depreciation) }}
            </td>
            <td class="px-3 py-2.5 text-right text-text-primary font-mono tabular-nums">
              {{ formatCurrency(row.book_value) }}
            </td>
          </tr>
          <tr v-if="depreciationRows.length === 0">
            <td colspan="7" class="px-3 py-8 text-center text-text-muted text-sm">
              Keine Anlagen für dieses Jahr.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

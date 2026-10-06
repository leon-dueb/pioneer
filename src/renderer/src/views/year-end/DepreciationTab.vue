<script setup lang="ts">
import type { AssetWithDepreciation } from '../../../../shared/types'
import { formatAmount, formatDate } from '../../lib/formatters'

defineProps<{
  depreciationRows: AssetWithDepreciation[]
  depreciationTotal: number
  activeYear: number
}>()
</script>

<template>
  <section class="flex flex-col gap-4">
    <p class="max-w-measure text-small text-ink-2">
      Aktive und verkaufte Anlagen, gerechnet für {{ activeYear }}. Linear über die Nutzungsdauer:
      im Kaufjahr die volle Jahresabschreibung, im Verkaufsjahr die Hälfte.
    </p>

    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-small">
        <thead>
          <tr class="h-row border-b border-line text-label text-ink-3">
            <th class="px-3 text-left font-medium">Anlage</th>
            <th class="px-3 text-left font-medium">Kaufdatum</th>
            <th class="px-3 text-right font-medium">Basis CHF</th>
            <th class="px-3 text-right font-medium">Pro Jahr CHF</th>
            <th class="px-3 text-right font-medium">Bisher CHF</th>
            <th class="px-3 text-right font-medium">{{ activeYear }} CHF</th>
            <th class="px-3 text-right font-medium">Buchwert CHF</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in depreciationRows"
            :key="row.id"
            class="h-row border-b border-line-subtle text-ink"
          >
            <td class="px-3">{{ row.name }}</td>
            <td class="px-3 text-ink-2 tabular">{{ formatDate(row.purchase_date) }}</td>
            <td class="px-3 text-right whitespace-nowrap tabular">
              {{ formatAmount(row.depreciable_base) }}
            </td>
            <td class="px-3 text-right whitespace-nowrap tabular">
              {{ formatAmount(row.annual_depreciation) }}
            </td>
            <td class="px-3 text-right whitespace-nowrap text-ink-2 tabular">
              {{ formatAmount(row.prior_total) }}
            </td>
            <td class="px-3 text-right whitespace-nowrap tabular">
              {{ formatAmount(row.this_year_depreciation) }}
            </td>
            <td class="px-3 text-right whitespace-nowrap tabular">
              {{ formatAmount(row.book_value) }}
            </td>
          </tr>
          <tr v-if="depreciationRows.length === 0">
            <td colspan="7" class="px-3 py-8 text-ink-3">Für dieses Jahr gibt es keine Anlagen.</td>
          </tr>
        </tbody>
        <tfoot v-if="depreciationRows.length > 0">
          <tr class="h-row font-semibold text-ink">
            <td class="px-3" colspan="5">Total Abschreibungen {{ activeYear }}</td>
            <td
              class="border-b-4 border-double border-ink px-3 text-right whitespace-nowrap tabular"
            >
              {{ formatAmount(depreciationTotal) }}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>

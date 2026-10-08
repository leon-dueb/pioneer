<script setup lang="ts">
// Paid income and expenses per month as paired columns. Income is ink-2, expenses the quieter
// control line: two inks, never green and red. Each month is one hover/focus target with a
// tooltip of the exact amounts; a visually hidden table carries the same figures.
import { computed, ref } from 'vue'
import type { OverviewMonth } from '../../../../shared/contracts'
import { columnPath, niceCeil } from '../../lib/chart'
import { formatAmount, formatAmountWhole, formatCurrency } from '../../lib/formatters'
import { MONTH_NAMES } from '../../lib/list-state'

const props = defineProps<{
  months: OverviewMonth[]
  year: number
}>()

// Plot geometry in px; the horizontal axis is in percent of the width, so it needs no measuring.
const HEIGHT = 144
const BASELINE = 120
const PLOT = 112
const BAR = 12
const GAP = 2

const max = computed(() =>
  niceCeil(Math.max(0, ...props.months.flatMap((m) => [m.incomeCents, m.expenseCents])))
)

function barHeight(cents: number): number {
  if (max.value === 0 || cents <= 0) return 0
  // A month with any payment keeps a visible sliver.
  return Math.max(2, (cents / max.value) * PLOT)
}

const gridlines = computed(() =>
  max.value === 0
    ? []
    : [max.value, max.value / 2].map((cents) => ({
        y: BASELINE - (cents / max.value) * PLOT,
        label: formatAmountWhole(cents / 100)
      }))
)

const columns = computed(() =>
  props.months.map((month, index) => ({
    ...month,
    name: MONTH_NAMES[month.month - 1] ?? '',
    initial: (MONTH_NAMES[month.month - 1] ?? '').charAt(0),
    center: `${((index + 0.5) / props.months.length) * 100}%`,
    income: columnPath(-BAR - GAP / 2, BAR, barHeight(month.incomeCents), BASELINE),
    expense: columnPath(GAP / 2, BAR, barHeight(month.expenseCents), BASELINE)
  }))
)

const active = ref<number | null>(null)
const activeColumn = computed(() => (active.value === null ? null : columns.value[active.value]))

const targets = ref<HTMLElement | null>(null)

// Steps from the focused month, not the hovered one: the pointer may have moved or left.
function onKeydown(event: KeyboardEvent): void {
  const step = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[event.key]
  const month = Number((event.target as HTMLElement | null)?.dataset.month)
  const current = columns.value.findIndex((column) => column.month === month)
  if (step === undefined || current === -1) return
  event.preventDefault()
  const next = Math.min(Math.max(current + step, 0), columns.value.length - 1)
  targets.value?.querySelectorAll('button')[next]?.focus()
}

function describe(month: OverviewMonth): string {
  const name = MONTH_NAMES[month.month - 1] ?? ''
  return `${name}: Einnahmen ${formatCurrency(month.incomeCents / 100)}, Ausgaben ${formatCurrency(month.expenseCents / 100)}`
}
</script>

<template>
  <div>
    <div class="flex gap-3">
      <!-- Gridline labels, aligned with the lines drawn in the plot. -->
      <div class="relative w-12 shrink-0 text-right" :style="{ height: `${HEIGHT}px` }">
        <span
          v-for="line in gridlines"
          :key="line.y"
          class="absolute right-0 -translate-y-1/2 text-label text-ink-3 tabular"
          :style="{ top: `${line.y}px` }"
          aria-hidden="true"
          >{{ line.label }}</span
        >
      </div>

      <div class="relative min-w-0 flex-1" @mouseleave="active = null">
        <svg
          class="block w-full overflow-visible"
          :height="HEIGHT"
          aria-hidden="true"
          focusable="false"
        >
          <rect
            v-if="active !== null"
            :x="`${(active / months.length) * 100}%`"
            y="0"
            :width="`${100 / months.length}%`"
            :height="BASELINE"
            class="fill-hover"
          />
          <line
            v-for="line in gridlines"
            :key="line.y"
            x1="0"
            x2="100%"
            :y1="line.y"
            :y2="line.y"
            class="stroke-line-subtle"
            stroke-width="1"
          />
          <line x1="0" x2="100%" :y1="BASELINE" :y2="BASELINE" class="stroke-line" />
          <svg v-for="column in columns" :key="column.month" :x="column.center" overflow="visible">
            <path v-if="column.income" :d="column.income" class="fill-ink-2" />
            <path v-if="column.expense" :d="column.expense" class="fill-line-control" />
            <text
              x="0"
              :y="HEIGHT - 6"
              text-anchor="middle"
              class="fill-ink-3 text-label"
              :class="active !== null && columns[active] === column && 'fill-ink'"
            >
              {{ column.initial }}
            </text>
          </svg>
        </svg>

        <!-- One hit target per month, the full column high; one tab stop, ←/→ move between them. -->
        <div ref="targets" class="absolute inset-0 flex" @keydown="onKeydown">
          <button
            v-for="(column, index) in columns"
            :key="column.month"
            type="button"
            :data-month="column.month"
            :tabindex="index === (active ?? 0) ? 0 : -1"
            :aria-label="describe(column)"
            class="h-full flex-1 cursor-default rounded-xs focus-visible:outline-offset-0"
            @mouseenter="active = index"
            @focus="active = index"
            @blur="active = null"
          />
        </div>

        <div
          v-if="activeColumn"
          class="pointer-events-none absolute top-0 z-tooltip -translate-x-1/2 -translate-y-full rounded-sm border border-line bg-raised px-3 py-2 shadow-float"
          :style="{ left: activeColumn.center }"
          aria-hidden="true"
        >
          <p class="mb-1 text-label text-ink-2 whitespace-nowrap">
            {{ activeColumn.name }} {{ year }}
          </p>
          <div class="grid grid-cols-[auto_auto_auto] items-center gap-x-2 gap-y-0.5 text-small">
            <span class="h-0.5 w-3 rounded-full bg-ink-2" />
            <span class="text-right font-medium text-ink tabular">
              {{ formatAmount(activeColumn.incomeCents / 100) }}
            </span>
            <span class="text-ink-3">Einnahmen</span>
            <span class="h-0.5 w-3 rounded-full bg-line-control" />
            <span class="text-right font-medium text-ink tabular">
              {{ formatAmount(activeColumn.expenseCents / 100) }}
            </span>
            <span class="text-ink-3">Ausgaben</span>
          </div>
        </div>
      </div>
    </div>

    <table class="sr-only">
      <caption>
        Bezahlte Einnahmen und Ausgaben pro Monat
        {{
          year
        }}
      </caption>
      <thead>
        <tr>
          <th scope="col">Monat</th>
          <th scope="col">Einnahmen CHF</th>
          <th scope="col">Ausgaben CHF</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="column in columns" :key="column.month">
          <th scope="row">{{ column.name }}</th>
          <td>{{ formatAmount(column.incomeCents / 100) }}</td>
          <td>{{ formatAmount(column.expenseCents / 100) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

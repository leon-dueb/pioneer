<script setup lang="ts">
// Übersicht: the year's paid figures from the shared overview report (the same numbers as the
// year-end and the exports), the months as a strip, then what is open and what was booked last.
// Every row leads to its record.
import { computed } from 'vue'
import { PhPlus } from '@phosphor-icons/vue'
import { activeYear } from '../composables/useAppState'
import { openCaptureMenu } from '../composables/useCaptureMenu'
import { useTransactions } from '../composables/useTransactions'
import { useOverviewReport, mergeOpenItems, type OpenItemRow } from '../composables/useReports'
import { formatAmount, formatDate, transactionTypeLabel } from '../lib/formatters'
import { isDueSoon } from '../lib/due-status'
import { signedCents, sourceRoute } from '../lib/journal'
import type { StatusVariant } from '../lib/formatters'
import type { Transaction } from '../../../shared/types'
import PageShell from '../components/ui/PageShell.vue'
import Button from '../components/ui/Button.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Figure from '../components/ui/Figure.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import MonthStrip from '../components/dashboard/MonthStrip.vue'
import { useToday } from '../composables/useToday'

const { report, error: reportError, load: loadReport } = useOverviewReport(activeYear)
const {
  transactions,
  loading: transactionsLoading,
  error: transactionsError,
  load: loadTransactions
} = useTransactions(activeYear)

// Either source failing would otherwise pass for an empty year.
const loadError = computed(() => reportError.value ?? transactionsError.value)

function reload(): void {
  if (reportError.value) void loadReport()
  if (transactionsError.value) void loadTransactions()
}

const ready = computed(() => report.value !== null && !transactionsLoading.value)

const openItems = computed(() =>
  report.value ? mergeOpenItems(report.value.openIncome, report.value.openExpenses) : []
)

const recent = computed(() =>
  [...transactions.value].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 8)
)

const hasAnyData = computed(() => transactions.value.length > 0 || openItems.value.length > 0)

const netNote = computed(() => {
  const net = report.value?.netCashCents ?? 0
  if (net > 0) return 'Überschuss, Einnahmen minus Ausgaben'
  if (net < 0) return 'Fehlbetrag, Einnahmen minus Ausgaben'
  return 'Einnahmen minus Ausgaben'
})

// ─── Offen ─────────────────────────────────────────────────────────

/** "invoice:12" → the invoice in Einnahmen; "transaction:5" → the expense editor. */
function openItemRoute(item: OpenItemRow): string {
  const [kind, id] = item.id.split(':')
  return kind === 'invoice' ? `/invoices?select=invoice-${id}` : `/expenses/${id}/edit`
}

function openItemCents(item: OpenItemRow): number {
  return item.kind === 'expense' ? -item.amountCents : item.amountCents
}

const today = useToday()

function dueStatus(item: OpenItemRow): { label: string; variant: StatusVariant } | null {
  if (!item.dueDate) return null
  if (item.dueDate < today.value) return { label: 'Überfällig', variant: 'negative' }
  if (isDueSoon(item.dueDate, today.value)) return { label: 'Fällig bald', variant: 'caution' }
  return null
}

// ─── Zuletzt ───────────────────────────────────────────────────────

function bookingRoute(row: Transaction): string {
  return sourceRoute(row) ?? `/transactions?select=${row.id}`
}

function bookingLabel(row: Transaction): string {
  return row.description?.trim() || transactionTypeLabel[row.type]
}
</script>

<template>
  <PageShell title="Übersicht" :subtitle="`${activeYear}`" narrow>
    <div
      v-if="loadError"
      class="flex flex-wrap items-center gap-4 rounded-md border border-line bg-surface p-4"
    >
      <StatusPill variant="negative">Fehler</StatusPill>
      <p class="min-w-0 flex-1 text-small text-ink-2">
        Die Übersicht konnte nicht geladen werden: {{ loadError }}
      </p>
      <Button size="sm" @click="reload">Erneut laden</Button>
    </div>

    <template v-else-if="ready && report">
      <EmptyState
        v-if="!hasAnyData"
        title="Noch keine Buchungen"
        :description="`${activeYear} ist noch ein leeres Blatt. Die erste Rechnung schreibt sich am schwersten.`"
      >
        <Button :icon="PhPlus" @click="openCaptureMenu">Erfassen</Button>
      </EmptyState>

      <div v-else class="flex flex-col gap-6">
        <section aria-label="Kennzahlen">
          <div
            class="grid grid-cols-1 divide-y divide-line-subtle rounded-md border border-line bg-surface md:grid-cols-3 md:divide-x md:divide-y-0"
          >
            <Figure
              class="p-4"
              label="Einnahmen bezahlt"
              :cents="report.paidIncomeCents"
              note="Zahlungseingänge im Jahr"
            />
            <Figure
              class="p-4"
              label="Ausgaben bezahlt"
              :cents="report.paidExpenseCents"
              note="Zahlungsausgänge im Jahr"
            />
            <Figure class="p-4" label="Netto" :cents="report.netCashCents" :note="netNote" />
          </div>
          <p class="mt-2 text-label text-ink-3">
            Nach Zahlungsdatum, beide Konten. Privatbuchungen zählen nicht dazu.
          </p>
        </section>

        <section class="rounded-md border border-line bg-surface p-4" aria-labelledby="months">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="months" class="text-heading font-semibold text-ink">Monate</h2>
            <div class="flex items-center gap-4 text-label text-ink-2" aria-hidden="true">
              <span class="flex items-center gap-1.5">
                <span class="size-2.5 rounded-xs bg-ink-2" />Einnahmen
              </span>
              <span class="flex items-center gap-1.5">
                <span class="size-2.5 rounded-xs bg-line-control" />Ausgaben
              </span>
            </div>
          </div>
          <MonthStrip :months="report.monthly" :year="activeYear" />
        </section>

        <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <section class="rounded-md border border-line bg-surface" aria-labelledby="open">
            <header class="flex items-baseline justify-between gap-2 px-4 pt-4 pb-2">
              <h2 id="open" class="text-heading font-semibold text-ink">Offen</h2>
              <span class="text-label text-ink-3">alle Jahre</span>
            </header>
            <ul v-if="openItems.length > 0">
              <li v-for="item in openItems" :key="item.id">
                <RouterLink
                  :to="openItemRoute(item)"
                  class="flex min-h-row items-center gap-3 border-t border-line-subtle px-4 py-2 text-small transition-colors duration-hover ease-out hover:bg-hover"
                >
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-ink">{{ item.label }}</span>
                    <span class="block text-label text-ink-3">
                      {{ item.kind === 'income' ? 'Rechnung' : 'Ausgabe'
                      }}<template v-if="item.dueDate">
                        · fällig {{ formatDate(item.dueDate) }}</template
                      >
                    </span>
                  </span>
                  <StatusPill v-if="dueStatus(item)" :variant="dueStatus(item)!.variant">
                    {{ dueStatus(item)!.label }}
                  </StatusPill>
                  <span class="shrink-0 text-right text-ink tabular">
                    {{ formatAmount(openItemCents(item) / 100) }}
                  </span>
                </RouterLink>
              </li>
            </ul>
            <p v-else class="border-t border-line-subtle px-4 py-4 text-small text-ink-3">
              Nichts offen. So darf es bleiben.
            </p>
          </section>

          <section class="rounded-md border border-line bg-surface" aria-labelledby="recent">
            <header class="flex items-baseline justify-between gap-2 px-4 pt-4 pb-2">
              <h2 id="recent" class="text-heading font-semibold text-ink">Zuletzt</h2>
              <RouterLink
                to="/transactions"
                class="rounded-xs text-label text-ink-2 transition-colors duration-hover ease-out hover:text-ink"
              >
                Alle Buchungen
              </RouterLink>
            </header>
            <ul v-if="recent.length > 0">
              <li v-for="row in recent" :key="row.id">
                <RouterLink
                  :to="bookingRoute(row)"
                  class="flex min-h-row items-center gap-3 border-t border-line-subtle px-4 py-2 text-small transition-colors duration-hover ease-out hover:bg-hover"
                >
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-ink">{{ bookingLabel(row) }}</span>
                    <span class="block text-label text-ink-3">
                      {{ formatDate(row.date) }} · {{ transactionTypeLabel[row.type] }}
                    </span>
                  </span>
                  <span class="shrink-0 text-right text-ink tabular">
                    {{ formatAmount(signedCents(row) / 100) }}
                  </span>
                </RouterLink>
              </li>
            </ul>
            <p v-else class="border-t border-line-subtle px-4 py-4 text-small text-ink-3">
              Noch keine Buchungen in {{ activeYear }}.
            </p>
          </section>
        </div>
      </div>
    </template>
  </PageShell>
</template>

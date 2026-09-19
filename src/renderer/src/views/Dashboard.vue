<script setup lang="ts">
// Task 11 (Pioneer refinement): replaces the old chart-heavy dashboard
// (Chart.js bar/doughnut/line charts that recomputed income/expense/account
// splits straight from raw transactions) with the shared `reports:overview`
// payload (buildOverviewReport in src/main/services/reports.ts — Task 7).
// Per the design spec ("Financial definitions and year-end"): three paid
// cash figures using payment date, a compact "Offen" list, recent activity,
// and direct create/import/expense actions. Cash totals stay strictly
// selected-year-only; the open-items list is intentionally NOT year-scoped
// (see useReports.ts's mergeOpenItems doc comment for why, and the Task 11
// report for the suggested OverviewReport contract fix).
import { computed } from 'vue'
import {
  PhArrowCircleDown,
  PhArrowCircleUp,
  PhClipboardText,
  PhFileArrowUp,
  PhFilePlus,
  PhReceipt,
  PhWallet
} from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useOverviewReport, centsToChf, mergeOpenItems } from '../composables/useReports'
import { formatCurrency, formatDate } from '../lib/formatters'
import PageShell from '../components/ui/PageShell.vue'
import Button from '../components/ui/button/Button.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Icon from '../components/ui/Icon.vue'
import RollingCurrency from '../components/dashboard/RollingCurrency.vue'

const router = useRouter()

const {
  report,
  loading: reportLoading,
  error: reportError,
  load: loadReport
} = useOverviewReport(activeYear)
// Recent-activity list only — this is a list of records, not a recomputed total, so pulling it
// from the existing transactions composable doesn't reintroduce the "duplicate calculation"
// problem the report replaces.
const { transactions, loading: transactionsLoading } = useTransactions(activeYear)

const loading = computed(() => reportLoading.value || transactionsLoading.value)

const openItems = computed(() =>
  report.value ? mergeOpenItems(report.value.openIncome, report.value.openExpenses) : []
)

const recentActivity = computed(() =>
  [...transactions.value].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 8)
)

const openCreateTransaction = async (): Promise<void> => {
  await router.push({ path: '/buchung/neu', query: { source: 'dashboard' } })
}

const openImportInvoice = async (): Promise<void> => {
  await router.push('/invoices')
}

const openCreateExpense = async (): Promise<void> => {
  await router.push('/expenses/new')
}

const activityLabel = (type: string): string => {
  const labels: Record<string, string> = {
    income: 'Einnahme',
    expense: 'Ausgabe',
    capital_expenditure: 'Investition',
    private_einlage: 'Privateinlage',
    private_entnahme: 'Privatentnahme'
  }
  return labels[type] || type
}

const hasAnyData = computed(() => transactions.value.length > 0 || openItems.value.length > 0)
</script>

<template>
  <PageShell title="Übersicht" :subtitle="`${activeYear}`" narrow>
    <template #actions>
      <Button variant="secondary" @click="openCreateExpense">
        <PhReceipt :size="16" aria-hidden="true" />
        Ausgabe erfassen
      </Button>
      <Button variant="secondary" @click="openImportInvoice">
        <PhFileArrowUp :size="16" aria-hidden="true" />
        Rechnung importieren
      </Button>
      <Button variant="primary" @click="openCreateTransaction">
        <PhFilePlus :size="16" aria-hidden="true" />
        Neue Buchung
      </Button>
    </template>

    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div v-for="n in 3" :key="n" class="h-32 animate-pulse rounded-lg bg-bg-hover" />
    </div>

    <div v-else-if="reportError" class="rounded-lg border border-danger/40 bg-danger-bg p-5">
      <h2 class="text-sm font-semibold text-danger mb-1">Übersicht konnte nicht geladen werden</h2>
      <p class="text-xs text-danger/70 mb-4 break-all">{{ reportError }}</p>
      <Button variant="secondary" size="sm" @click="loadReport">Erneut laden</Button>
    </div>

    <EmptyState
      v-else-if="!hasAnyData"
      :icon="PhWallet"
      title="Noch keine Buchungen vorhanden"
      :description="`Für ${activeYear} wurden noch keine Buchungen erfasst.`"
    >
      <Button variant="primary" @click="openCreateTransaction">
        <PhFilePlus :size="16" aria-hidden="true" />
        Erste Buchung erfassen
      </Button>
    </EmptyState>

    <div v-else class="space-y-5">
      <div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <article class="metric-card">
            <p class="metric-label">Einnahmen bezahlt</p>
            <p class="metric-value text-success">
              <RollingCurrency :value="centsToChf(report!.paidIncomeCents)" />
            </p>
            <p class="metric-sub"><PhArrowCircleUp :size="14" /> Zahlungseingang im Jahr</p>
          </article>
          <article class="metric-card">
            <p class="metric-label">Ausgaben bezahlt</p>
            <p class="metric-value text-danger">
              <RollingCurrency :value="centsToChf(report!.paidExpenseCents)" />
            </p>
            <p class="metric-sub"><PhArrowCircleDown :size="14" /> Zahlungsausgang im Jahr</p>
          </article>
          <article class="metric-card">
            <p class="metric-label">Netto-Geldfluss</p>
            <p
              class="metric-value"
              :class="report!.netCashCents >= 0 ? 'text-success' : 'text-danger'"
            >
              <RollingCurrency :value="centsToChf(report!.netCashCents)" />
            </p>
            <p class="metric-sub">Einnahmen minus Ausgaben, bezahlt</p>
          </article>
        </div>
        <p class="mt-2 text-xs text-text-muted">
          Erfasste Geschäftsvorgänge, beide Konten — keine Bankguthaben. Private Ein-/Auszahlungen
          sind hier ausgeschlossen (siehe Journal / Privatkonto).
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <article class="chart-card">
          <header class="chart-head">
            <h2>Offen</h2>
            <p>
              Offene Rechnungen und Ausgaben — unabhängig vom gewählten Jahr, solange sie noch offen
              sind.
            </p>
          </header>

          <ul v-if="openItems.length > 0" class="space-y-2">
            <li
              v-for="item in openItems"
              :key="item.id"
              class="flex items-center justify-between gap-3 rounded-md border border-border-subtle bg-bg px-3 py-2.5"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span
                    class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium"
                    :class="
                      item.kind === 'income'
                        ? 'bg-success-bg text-success'
                        : 'bg-danger-bg text-danger'
                    "
                  >
                    {{ item.kind === 'income' ? 'Einnahme' : 'Ausgabe' }}
                  </span>
                  <span class="truncate text-sm text-text-primary">{{ item.label }}</span>
                </div>
                <p v-if="item.dueDate" class="mt-0.5 text-xs text-text-muted">
                  Fällig {{ formatDate(item.dueDate) }}
                </p>
              </div>
              <span class="shrink-0 text-sm font-medium tabular-nums text-text-primary">
                {{ formatCurrency(centsToChf(item.amountCents)) }}
              </span>
            </li>
          </ul>
          <p v-else class="text-sm text-text-muted">Keine offenen Posten.</p>
        </article>

        <article class="chart-card">
          <header class="chart-head">
            <h2>Letzte Aktivität</h2>
            <p>Zuletzt erfasste Buchungen im Jahr {{ activeYear }}</p>
          </header>

          <ul v-if="recentActivity.length > 0" class="space-y-2">
            <li
              v-for="entry in recentActivity"
              :key="entry.id"
              class="flex items-center justify-between gap-3 rounded-md border border-border-subtle bg-bg px-3 py-2.5"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <Icon
                    :icon="PhClipboardText"
                    :size="13"
                    class="text-text-muted shrink-0"
                    aria-hidden="true"
                  />
                  <span class="truncate text-sm text-text-primary">{{
                    entry.description || activityLabel(entry.type)
                  }}</span>
                </div>
                <p class="mt-0.5 text-xs text-text-muted">
                  {{ formatDate(entry.date) }} · {{ activityLabel(entry.type) }}
                </p>
              </div>
              <span class="shrink-0 text-sm font-medium tabular-nums text-text-primary">
                {{ formatCurrency(entry.amount) }}
              </span>
            </li>
          </ul>
          <p v-else class="text-sm text-text-muted">Noch keine Buchungen im gewählten Jahr.</p>
        </article>
      </div>
    </div>
  </PageShell>
</template>

<style scoped>
.metric-card {
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  border-radius: 10px;
  padding: 16px;
}

.metric-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.metric-value {
  margin-top: 6px;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.metric-value :deep(span) {
  display: inline-block;
}

.metric-sub {
  margin-top: 6px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.chart-card {
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  border-radius: 12px;
  padding: 14px;
}

.chart-head {
  margin-bottom: 10px;
}

.chart-head h2 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.chart-head p {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-muted);
}
</style>

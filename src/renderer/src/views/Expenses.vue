<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { PhPaperclip, PhPlus, PhReceipt } from '@phosphor-icons/vue'
import type { Category, Project, Transaction } from '../../../shared/types'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useListState } from '../composables/useListState'
import { useSoftDelete } from '../composables/useSoftDelete'
import { formatAmount, formatDate, paymentStatusPill } from '../lib/formatters'
import { getPaymentDisplayStatus } from '../lib/due-status'
import { statusOptions, toCents } from '../lib/list-state'
import {
  ASSET_CATEGORY,
  EXPENSE_STATUS_LABELS,
  expenseCategory,
  expenseStatus,
  isExpense,
  matchesCategory,
  type ExpenseStatus
} from '../lib/expense-list'
import Button from '../components/ui/Button.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import TrayDrawing from '../components/ui/drawings/TrayDrawing.vue'
import LedgerLayout from '../components/ui/LedgerLayout.vue'
import LedgerTable, { type LedgerColumn } from '../components/ui/LedgerTable.vue'
import ListToolbar from '../components/ui/ListToolbar.vue'
import NoResults from '../components/ui/NoResults.vue'
import PageShell from '../components/ui/PageShell.vue'
import Select from '../components/ui/Select.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import Inspector from '../components/ui/Inspector.vue'
import ExpenseInspector from '../components/expenses/ExpenseInspector.vue'
import ReceiptPrint from '../components/expenses/ReceiptPrint.vue'
import { takePendingReceipt } from '../composables/usePendingReceipt'
import { useToday } from '../composables/useToday'

const router = useRouter()
const { transactions, loading, error, load, upsertLocal, removeLocal } = useTransactions(activeYear)
const { softDelete } = useSoftDelete()

const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

onMounted(async () => {
  categories.value = await window.api.settings.getActiveCategories()
  projects.value = await window.api.settings.getProjects()
})

const today = useToday()
const expenses = computed(() => transactions.value.filter(isExpense))

const projectName = (row: Transaction): string | null =>
  projects.value.find((project) => project.id === row.project_id)?.name ?? null

// Active categories plus any still used by a row (archived ones), then asset purchases.
const categoryFilterOptions = computed(() => {
  const names = new Set(categories.value.map((category) => category.name))
  for (const row of expenses.value) if (row.category_name) names.add(row.category_name)
  const sorted = [...names].sort((a, b) => a.localeCompare(b, 'de-CH'))
  return [
    { value: null, label: 'Alle Kategorien' },
    ...sorted.map((name) => ({ value: name, label: name })),
    { value: ASSET_CATEGORY, label: 'Anlagen' }
  ]
})

const list = useListState(
  'expenses',
  { sort: { key: 'date', dir: 'desc' }, filters: { category: null } },
  {
    status: EXPENSE_STATUS_LABELS,
    filters: {
      category: {
        name: 'Kategorie',
        value: (value) => (value === ASSET_CATEGORY ? 'Anlagen' : String(value))
      }
    }
  }
)

const STATUS_ORDER: Record<ExpenseStatus, number> = { overdue: 0, to_pay: 1, paid: 2 }

const result = list.apply(expenses, {
  search: ['description', 'notes', expenseCategory, projectName],
  amount: (row) => toCents(row.amount),
  date: (row) => row.date,
  status: (row) => expenseStatus(row, today.value),
  filters: { category: (row, value) => matchesCategory(row, value) },
  sort: {
    date: (row) => row.date,
    description: (row) => row.description ?? '',
    status: (row) => STATUS_ORDER[expenseStatus(row, today.value)],
    amount: (row) => toCents(row.amount)
  }
})

const statusFilterOptions = computed(() =>
  statusOptions(EXPENSE_STATUS_LABELS, result.value.counts)
)

const columns: LedgerColumn<Transaction>[] = [
  { key: 'date', label: 'Datum', kind: 'date', width: '5.25rem', sortable: true },
  { key: 'description', label: 'Beschreibung', sortable: true },
  { key: 'status', label: 'Status', width: '7.5rem', sortable: true },
  {
    key: 'amount',
    label: 'Betrag',
    unit: 'CHF',
    kind: 'amount',
    width: '7rem',
    sortable: true,
    value: (row) => toCents(row.amount)
  }
]

const unpaidCents = computed(() =>
  result.value.visible
    .filter((row) => expenseStatus(row, today.value) !== 'paid')
    .reduce((sum, row) => sum + toCents(row.amount), 0)
)

// Everything shown, paid or not; the note names the unpaid part.
const total = computed(() => ({
  label: 'Total',
  note: unpaidCents.value > 0 ? `davon unbezahlt ${formatAmount(unpaidCents.value / 100)}` : '',
  cents: result.value.totalCents
}))

// The list is one year, so the year is noise here; the month rows and the inspector carry it.
const shortDate = (iso: string): string => formatDate(iso).slice(0, 6)

const statusPill = (row: Transaction): ReturnType<typeof paymentStatusPill> =>
  paymentStatusPill(getPaymentDisplayStatus(row, today.value), row.type)

const selectedId = ref<number | null>(null)
const selected = computed(
  () => result.value.visible.find((row) => row.id === selectedId.value) ?? null
)

// A row filtered out of view is no longer selected.
watch(selected, (row) => {
  if (!row && selectedId.value !== null && !loading.value) selectedId.value = null
})

function openEditor(row: Transaction): void {
  void router.push(`/expenses/${row.id}/edit`)
}

function createExpense(): void {
  void router.push('/expenses/new')
}

// Paying an expense (or undoing it) can move its booking date out of this year's list.
function onUpdated(row: Transaction): void {
  if (row.date.startsWith(String(activeYear.value))) upsertLocal(row)
  else removeLocal(row.id)
}

// ─── Receipt tray: a just-captured receipt prints, then is filed into its month ─────
const handoff = takePendingReceipt()
const printing = ref<Transaction | null>(null)
const bumped = ref<string | null>(null)
const ledger = ref<{ $el: HTMLElement } | null>(null)

// Until it is filed, the printing receipt isn't in the tray yet; filing it bumps the count.
const receiptCount = (rows: Transaction[]): number =>
  rows.filter((row) => row.file_path && row.id !== printing.value?.id).length

const trayOf = (month: string): HTMLElement | null =>
  ledger.value?.$el.querySelector<HTMLElement>(`[data-group="${month}"] [data-receipt-tray]`) ??
  null

// The flight target; null (list not grouped by month) lets the receipt fade in place.
function printTarget(): HTMLElement | null {
  const tray = printing.value ? trayOf(printing.value.date.slice(0, 7)) : null
  tray?.closest('tr')?.scrollIntoView({ block: 'nearest' })
  return tray
}

function bump(month: string): void {
  if (trayOf(month)) bumped.value = month
}

async function onFiled(): Promise<void> {
  const filed = printing.value
  printing.value = null
  if (!filed) return
  await nextTick()
  bump(filed.date.slice(0, 7))
  // A row the user clicked meanwhile stays selected.
  if (selectedId.value === null) selectedId.value = filed.id
}

// Plays once, after the list has loaded; a receipt booked into another year has no tray here.
if (handoff) {
  const stop = watch(loading, async (now) => {
    if (now) return
    stop()
    await nextTick()
    if (handoff.kind === 'bump') bump(handoff.month)
    else printing.value = expenses.value.find((row) => row.id === handoff.expense.id) ?? null
  })
}

async function deleteExpense(row: Transaction): Promise<void> {
  const rows = result.value.visible
  const index = rows.findIndex((entry) => entry.id === row.id)
  const next = rows[index + 1] ?? rows[index - 1] ?? null
  await softDelete({
    run: () => window.api.transactions.softDelete(row.id),
    key: row.id,
    label: row.type === 'capital_expenditure' ? 'Investition' : 'Ausgabe',
    onDone: () => {
      removeLocal(row.id)
      if (selectedId.value === row.id) selectedId.value = next?.id ?? null
    },
    onRestored: load
  })
}
</script>

<template>
  <PageShell title="Ausgaben" :subtitle="`${activeYear}`" fill>
    <template #actions>
      <Button variant="signal" :icon="PhPlus" @click="createExpense">Ausgabe erfassen</Button>
    </template>

    <LedgerLayout>
      <template #toolbar>
        <ListToolbar
          v-model:search="list.state.search"
          v-model:status="list.state.status"
          v-model:period="list.state.period"
          :status-options="statusFilterOptions"
          :chips="list.activeChips"
          :shown="result.visible.length"
          :total="result.total"
          :total-cents="result.totalCents"
          search-placeholder="Suchen"
          @clear="list.reset()"
        >
          <template #filters>
            <div class="w-44">
              <Select
                :model-value="list.state.filters.category"
                :options="categoryFilterOptions"
                aria-label="Kategorie"
                @update:model-value="list.setFilter('category', $event)"
              />
            </div>
          </template>
        </ListToolbar>
      </template>

      <LedgerTable
        ref="ledger"
        v-model:sort="list.state.sort"
        v-model:selected-key="selectedId"
        :columns="columns"
        :rows="result.visible"
        row-key="id"
        label="Ausgaben"
        :group-by="list.state.sort.key === 'date' ? (row) => row.date : undefined"
        :group-total="(rows) => rows.reduce((sum, row) => sum + toCents(row.amount), 0)"
        :total="total"
        :loading="loading"
        @open="openEditor"
        @delete="deleteExpense"
      >
        <template #cell-date="{ row }">
          <time :datetime="row.date">{{ shortDate(row.date) }}</time>
        </template>
        <template #cell-description="{ row }">
          <span class="flex min-w-0 items-center gap-2">
            <span class="min-w-0 truncate">{{ row.description || 'Ohne Beschreibung' }}</span>
            <span v-if="expenseCategory(row)" class="min-w-0 shrink-100 truncate text-ink-3">
              {{ expenseCategory(row) }}
            </span>
            <PhPaperclip
              v-if="row.file_path"
              class="size-icon-dense shrink-0 text-ink-3"
              aria-label="Mit Beleg"
            />
          </span>
        </template>
        <template #cell-status="{ row }">
          <StatusPill :variant="statusPill(row).variant">{{ statusPill(row).label }}</StatusPill>
        </template>
        <template #empty>
          <div v-if="error" class="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p class="text-body text-ink-2">Die Ausgaben liessen sich nicht laden: {{ error }}</p>
            <Button size="sm" @click="load">Erneut laden</Button>
          </div>
          <EmptyState
            v-else-if="expenses.length === 0"
            title="Noch keine Ausgaben"
            :description="`Das Belegfach für ${activeYear} ist leer. Geniess es, solange es dauert.`"
          >
            <template #drawing><TrayDrawing /></template>
          </EmptyState>
          <NoResults v-else @clear="list.reset()" />
        </template>
        <template #group="{ month, rows }">
          <span
            v-if="receiptCount(rows) > 0 || printing?.date.slice(0, 7) === month"
            data-receipt-tray
            class="ml-3 inline-flex items-center gap-1 align-middle font-normal text-ink-3"
          >
            <PhReceipt class="size-icon-dense" aria-hidden="true" />
            <span class="sr-only">Belege</span>
            <span
              class="inline-block tabular"
              :class="bumped === month && 'tray-bump'"
              @animationend="bumped = null"
              >{{ receiptCount(rows) }}</span
            >
          </span>
        </template>
      </LedgerTable>
      <ReceiptPrint
        v-if="printing"
        :key="printing.id"
        :expense="printing"
        :target="printTarget"
        @filed="onFiled"
      />

      <template #inspector>
        <ExpenseInspector
          v-if="selected"
          :key="selected.id"
          :expense="selected"
          :categories="categories"
          :projects="projects"
          @updated="onUpdated"
          @edit="openEditor(selected)"
          @delete="deleteExpense(selected)"
          @close="selectedId = null"
        />
        <Inspector v-else empty />
      </template>
    </LedgerLayout>
  </PageShell>
</template>

<style scoped>
.tray-bump {
  animation: tray-bump var(--duration-travel) var(--ease-moment);
}

@keyframes tray-bump {
  50% {
    transform: scale(1.35);
  }
}
</style>

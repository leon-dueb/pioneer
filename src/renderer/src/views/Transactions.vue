<script setup lang="ts">
// Buchungen: the journal. Every booking of the year in one table, read-only for documents (they
// open in their own editor); private deposits and withdrawals are recorded and edited in a sheet.
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PhArrowsLeftRight, PhDotsThree, PhPaperclip, PhTrash } from '@phosphor-icons/vue'
import type { Transaction } from '../../../shared/types'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useListState } from '../composables/useListState'
import { useSoftDelete } from '../composables/useSoftDelete'
import { useFeedback } from '../composables/useFeedback'
import { useMinWidth } from '../composables/useMinWidth'
import {
  formatCurrency,
  formatDate,
  paymentStatusPill,
  transactionTypeLabel
} from '../lib/formatters'
import { getPaymentDisplayStatus } from '../lib/due-status'
import { errorMessage } from '../lib/error-message'
import { statusOptions } from '../lib/list-state'
import {
  JOURNAL_ART_LABELS,
  accountLabel,
  canDeleteFromJournal,
  isPrivateBooking,
  isUnpaid,
  journalArt,
  signedCents,
  sourceRoute
} from '../lib/journal'
import PageShell from '../components/ui/PageShell.vue'
import LedgerLayout from '../components/ui/LedgerLayout.vue'
import LedgerTable, { type LedgerColumn } from '../components/ui/LedgerTable.vue'
import ListToolbar from '../components/ui/ListToolbar.vue'
import Inspector from '../components/ui/Inspector.vue'
import InspectorSection from '../components/ui/InspectorSection.vue'
import Facts, { type Fact } from '../components/ui/Facts.vue'
import Menu, { type MenuEntry } from '../components/ui/Menu.vue'
import Button from '../components/ui/Button.vue'
import IconButton from '../components/ui/IconButton.vue'
import Select from '../components/ui/Select.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import SummitDrawing from '../components/ui/drawings/SummitDrawing.vue'
import NoResults from '../components/ui/NoResults.vue'
import PrivateBookingSheet from '../components/transactions/PrivateBookingSheet.vue'

const route = useRoute()
const router = useRouter()
const { transactions, loading, error, load, upsertLocal, removeLocal } = useTransactions(activeYear)
const { softDelete } = useSoftDelete()
const { showInfo, showError } = useFeedback()

// ─── Linked invoices (for "Rechnung INV-… öffnen" and searching by number) ──────

const invoiceNumbers = ref(new Map<number, string>())

watch(
  transactions,
  async (rows) => {
    const missing = [
      ...new Set(rows.flatMap((row) => (row.invoice_id != null ? [row.invoice_id] : [])))
    ].filter((id) => !invoiceNumbers.value.has(id))
    if (missing.length === 0) return
    const next = new Map(invoiceNumbers.value)
    // A payment can settle an invoice from an earlier year, so fetch those one by one.
    try {
      const listed = (await window.api.invoices.list(activeYear.value)) as {
        id: number
        number: string
      }[]
      for (const invoice of listed) next.set(invoice.id, invoice.number)
      for (const id of missing.filter((id) => !next.has(id))) {
        const invoice = (await window.api.invoices.get(id)) as { number: string } | null
        if (invoice) next.set(id, invoice.number)
      }
    } catch {
      // Without numbers the journal still works; the button falls back to "Rechnung öffnen".
    }
    invoiceNumbers.value = next
  },
  { immediate: true }
)

function invoiceNumber(row: Transaction): string {
  return row.invoice_id != null ? (invoiceNumbers.value.get(row.invoice_id) ?? '') : ''
}

function describe(row: Transaction): string {
  return row.description?.trim() || invoiceNumber(row) || transactionTypeLabel[row.type]
}

// ─── List ──────────────────────────────────────────────────────────

const ACCOUNT_OPTIONS = [
  { value: null, label: 'Alle Konten' },
  { value: 'business', label: 'Geschäft' },
  { value: 'private', label: 'Privat' }
]

const list = useListState(
  'transactions',
  { sort: { key: 'date', dir: 'desc' }, filters: { account: null } },
  {
    status: JOURNAL_ART_LABELS,
    statusName: 'Art',
    filters: {
      account: {
        name: 'Konto',
        value: (value) => ACCOUNT_OPTIONS.find((option) => option.value === value)?.label ?? ''
      }
    }
  }
)

const result = list.apply(transactions, {
  search: [
    describe,
    'notes',
    'category_name',
    'account_name',
    invoiceNumber,
    (row) => transactionTypeLabel[row.type]
  ],
  amount: signedCents,
  date: (row) => row.date,
  status: journalArt,
  filters: { account: (row, value) => row.account_type === value },
  sort: {
    date: (row) => `${row.date}-${String(row.id).padStart(9, '0')}`,
    description: describe,
    art: (row) => transactionTypeLabel[row.type],
    account: accountLabel,
    amount: signedCents
  }
})

const artOptions = computed(() => statusOptions(JOURNAL_ART_LABELS, result.value.counts))

// Next to the inspector a narrow window has no room for the Konto column; the Art cell then
// names the private account instead, the exception among business bookings.
const roomForAccount = useMinWidth(1300)

const columns = computed<LedgerColumn<Transaction>[]>(() => [
  { key: 'date', label: 'Datum', kind: 'date', width: '6rem', sortable: true },
  { key: 'description', label: 'Beschreibung', sortable: true, value: describe },
  {
    key: 'art',
    label: 'Art',
    width: '7.5rem',
    sortable: true,
    value: (row) => transactionTypeLabel[row.type]
  },
  ...(roomForAccount.value
    ? [{ key: 'account', label: 'Konto', width: '5.5rem', sortable: true, value: accountLabel }]
    : []),
  {
    key: 'amount',
    label: 'Betrag',
    unit: 'CHF',
    kind: 'amount',
    width: '7rem',
    sortable: true,
    value: signedCents
  }
])

const groupBy = computed(() =>
  list.state.sort.key === 'date' ? (row: Transaction) => row.date : undefined
)

function sumCents(rows: Transaction[]): number {
  return rows.reduce((sum, row) => sum + signedCents(row), 0)
}

const total = computed(() => {
  const unpaid = result.value.visible.filter(isUnpaid).length
  return {
    label: 'Saldo',
    note: `Zuflüsse minus Abflüsse${unpaid > 0 ? `, inkl. ${unpaid} offene` : ''}`,
    cents: result.value.totalCents
  }
})

function payPill(row: Transaction): ReturnType<typeof paymentStatusPill> {
  return paymentStatusPill(getPaymentDisplayStatus(row), row.type)
}

// ─── Selection ─────────────────────────────────────────────────────

const selectedKey = ref<number | null>(null)
/** A booking asked for by ?select=<id>, kept until the rows are there to select it. */
const pendingSelect = ref<number | null>(null)
const selected = computed(
  () => transactions.value.find((row) => row.id === selectedKey.value) ?? null
)

// Keep a visible row selected: the asked-for one, else the current one, else the first.
watch(
  () => result.value.visible,
  (rows) => {
    if (loading.value) return
    const wanted = pendingSelect.value ?? selectedKey.value
    pendingSelect.value = null
    selectedKey.value = rows.some((row) => row.id === wanted) ? wanted : (rows[0]?.id ?? null)
  },
  { immediate: true }
)

// ─── Private booking sheet ─────────────────────────────────────────

const sheetOpen = ref(false)
const sheetBooking = ref<Transaction | null>(null)

function recordPrivate(): void {
  sheetBooking.value = null
  sheetOpen.value = true
}

function editPrivate(row: Transaction): void {
  sheetBooking.value = row
  sheetOpen.value = true
}

function onSaved(row: Transaction): void {
  // A booking dated into another year leaves this year's journal.
  if (row.date.startsWith(String(activeYear.value))) {
    upsertLocal(row)
    selectedKey.value = row.id
  } else {
    removeLocal(row.id)
  }
}

// The Erfassen menu and the Übersicht link here: ?new=private opens the sheet, ?select=<id>
// selects a booking. The query is dropped once handled, so the same link works again. The route
// is global: while this page fades out, the next page's query must stay untouched.
watch(
  () => route.query,
  async (query) => {
    if (route.path !== '/transactions') return
    let handled = false
    if (query.new === 'private') {
      recordPrivate()
      handled = true
    }
    const id = Number(query.select)
    if (query.select !== undefined && Number.isInteger(id) && id > 0) {
      // Clear the filters so the booking is surely in the list.
      pendingSelect.value = id
      selectedKey.value = id
      list.reset()
      handled = true
    }
    if (handled) await router.replace({ query: {} })
  },
  { immediate: true }
)

// ─── Actions ───────────────────────────────────────────────────────

function sourceLabel(row: Transaction): string {
  if (row.type === 'income' && row.invoice_id != null) {
    const number = invoiceNumber(row)
    return number ? `Rechnung ${number} öffnen` : 'Rechnung öffnen'
  }
  if (row.type === 'income') return 'Einnahme öffnen'
  if (row.type === 'capital_expenditure') return 'Investition öffnen'
  return 'Ausgabe öffnen'
}

function openRow(row: Transaction): void {
  const target = sourceRoute(row)
  if (target) void router.push(target)
  else editPrivate(row)
}

async function openReceipt(row: Transaction): Promise<void> {
  if (!row.file_path) return
  try {
    await window.api.transactions.openReceiptFile(row.file_path)
  } catch (error) {
    showError(errorMessage(error, 'Der Beleg liess sich nicht öffnen.'))
  }
}

async function deleteRow(row: Transaction): Promise<void> {
  if (!canDeleteFromJournal(row)) {
    showInfo('Eine Rechnungszahlung machst du in der Rechnung rückgängig.')
    return
  }
  await softDelete({
    run: () => window.api.transactions.softDelete(row.id),
    key: row.id,
    label: transactionTypeLabel[row.type],
    onDone: () => {
      const rows = result.value.visible
      const index = rows.findIndex((entry) => entry.id === row.id)
      const next = rows[index + 1] ?? rows[index - 1] ?? null
      removeLocal(row.id)
      selectedKey.value = next?.id ?? null
    },
    onRestored: async () => {
      await load()
      selectedKey.value = row.id
    }
  })
}

const menuItems = computed<MenuEntry[]>(() => {
  const row = selected.value
  if (!row) return []
  const items: MenuEntry[] = []
  if (row.file_path) {
    items.push({ label: 'Beleg öffnen', icon: PhPaperclip, onSelect: () => void openReceipt(row) })
  }
  if (canDeleteFromJournal(row)) {
    items.push({
      label: 'Löschen',
      icon: PhTrash,
      shortcut: '⌫',
      danger: true,
      onSelect: () => void deleteRow(row)
    })
  }
  return items
})

// ─── Inspector facts ───────────────────────────────────────────────

const facts = computed<Fact[]>(() => {
  const row = selected.value
  if (!row) return []
  const items: Fact[] = [
    { label: 'Datum', value: formatDate(row.date), numeric: true },
    { label: 'Art', value: transactionTypeLabel[row.type] },
    { label: 'Konto', value: row.account_name || accountLabel(row) },
    { label: 'Betrag', value: formatCurrency(signedCents(row) / 100), numeric: true }
  ]
  if (row.invoice_id != null)
    items.push({ label: 'Rechnung', value: invoiceNumber(row), mono: true })
  if (row.category_name) items.push({ label: 'Kategorie', value: row.category_name })
  if (row.business_use_percent < 100) {
    items.push({ label: 'Geschäftsanteil', value: `${row.business_use_percent} %`, numeric: true })
  }
  if (row.type === 'expense' || row.type === 'capital_expenditure') {
    items.push({ key: 'payment', label: 'Zahlung' })
    if (row.document_date && row.document_date !== row.date) {
      items.push({ label: 'Belegdatum', value: formatDate(row.document_date), numeric: true })
    }
  }
  return items
})
</script>

<template>
  <PageShell title="Buchungen" :subtitle="`${activeYear}`" fill>
    <template #actions>
      <Button variant="signal" :icon="PhArrowsLeftRight" @click="recordPrivate">
        Privatbuchung erfassen
      </Button>
    </template>

    <LedgerLayout>
      <template #toolbar>
        <ListToolbar
          v-model:search="list.state.search"
          v-model:status="list.state.status"
          v-model:period="list.state.period"
          :status-options="artOptions"
          status-label="Art"
          :chips="list.activeChips"
          :shown="result.visible.length"
          :total="result.total"
          :total-cents="result.totalCents"
          search-placeholder="Beschreibung, Betrag, Rechnung"
          @clear="list.reset()"
        >
          <template #filters>
            <div class="w-36">
              <Select
                :model-value="list.state.filters.account"
                :options="ACCOUNT_OPTIONS"
                aria-label="Konto"
                @update:model-value="list.setFilter('account', $event)"
              />
            </div>
          </template>
        </ListToolbar>
      </template>

      <LedgerTable
        v-model:sort="list.state.sort"
        v-model:selected-key="selectedKey"
        :columns="columns"
        :rows="error ? [] : result.visible"
        row-key="id"
        label="Buchungen"
        :group-by="groupBy"
        :group-total="sumCents"
        :total="total"
        :loading="loading"
        @open="openRow"
        @delete="deleteRow"
      >
        <template #cell-description="{ row }">
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate">{{ describe(row) }}</span>
            <StatusPill v-if="isUnpaid(row)" :variant="payPill(row).variant" class="shrink-0">
              {{ payPill(row).label }}
            </StatusPill>
          </span>
        </template>
        <template #cell-art="{ row }">
          <span class="text-ink-2"
            >{{ transactionTypeLabel[row.type]
            }}<template v-if="!roomForAccount && row.account_type === 'private'">
              · Privat</template
            ></span
          >
        </template>
        <template #cell-account="{ row }">
          <span class="text-ink-2">{{ accountLabel(row) }}</span>
        </template>
        <template #empty>
          <div v-if="error" class="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p class="text-body text-ink-2">Die Buchungen liessen sich nicht laden: {{ error }}</p>
            <Button size="sm" @click="load">Erneut laden</Button>
          </div>
          <EmptyState
            v-else-if="result.total === 0"
            title="Noch keine Buchungen"
            :description="`${activeYear} ist noch ein leeres Blatt. Was du erfasst, landet von selbst hier.`"
          >
            <template #drawing><SummitDrawing /></template>
          </EmptyState>
          <NoResults v-else @clear="list.reset()" />
        </template>
      </LedgerTable>

      <template #inspector>
        <Inspector
          :empty="!selected"
          :title="selected ? describe(selected) : ''"
          @close="selectedKey = null"
        >
          <template v-if="selected" #primary>
            <Button v-if="isPrivateBooking(selected)" @click="editPrivate(selected)">
              Bearbeiten
            </Button>
            <Button v-else @click="openRow(selected)">{{ sourceLabel(selected) }}</Button>
          </template>
          <template v-if="menuItems.length > 0" #actions>
            <Menu :items="menuItems" align="end">
              <template #trigger>
                <IconButton :icon="PhDotsThree" label="Weitere Aktionen" size="sm" />
              </template>
            </Menu>
          </template>

          <template v-if="selected">
            <InspectorSection>
              <Facts :items="facts">
                <template #value-payment>
                  <StatusPill :variant="payPill(selected).variant">
                    {{ payPill(selected).label }}
                  </StatusPill>
                </template>
              </Facts>
            </InspectorSection>
            <InspectorSection v-if="selected.notes" title="Notiz">
              <p class="text-small whitespace-pre-line text-ink-2">{{ selected.notes }}</p>
            </InspectorSection>
            <InspectorSection v-if="!isPrivateBooking(selected)">
              <p class="text-small text-ink-3">
                {{
                  selected.invoice_id != null
                    ? 'Zahlung einer Rechnung. Ändern und rückgängig machen kannst du sie in der Rechnung.'
                    : 'Diese Buchung gehört zu einem Beleg. Bearbeite ihn in seinem Editor.'
                }}
              </p>
            </InspectorSection>
          </template>
        </Inspector>
      </template>
    </LedgerLayout>

    <PrivateBookingSheet v-model:open="sheetOpen" :transaction="sheetBooking" @saved="onSaved" />
  </PageShell>
</template>

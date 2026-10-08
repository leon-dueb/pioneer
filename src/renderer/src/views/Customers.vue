<script setup lang="ts">
import { errorMessage } from '../lib/error-message'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  PhArchive,
  PhArrowCounterClockwise,
  PhDotsThree,
  PhPencilSimple,
  PhPlus,
  PhTrash
} from '@phosphor-icons/vue'
import type { Customer, Invoice } from '../../../shared/types'
import Button from '../components/ui/Button.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import BookDrawing from '../components/ui/drawings/BookDrawing.vue'
import Facts from '../components/ui/Facts.vue'
import IconButton from '../components/ui/IconButton.vue'
import Inspector from '../components/ui/Inspector.vue'
import InspectorSection from '../components/ui/InspectorSection.vue'
import LedgerLayout from '../components/ui/LedgerLayout.vue'
import LedgerTable, { type LedgerColumn } from '../components/ui/LedgerTable.vue'
import ListToolbar from '../components/ui/ListToolbar.vue'
import Menu, { type MenuEntry } from '../components/ui/Menu.vue'
import NoResults from '../components/ui/NoResults.vue'
import PageShell from '../components/ui/PageShell.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import CustomerSheet from '../components/customers/CustomerSheet.vue'
import { activeYear } from '../composables/useAppState'
import { useListState } from '../composables/useListState'
import { useSoftDelete } from '../composables/useSoftDelete'
import { useToast } from '../composables/useToast'
import { customerAddress } from '../lib/customer-form'
import { formatAmount } from '../lib/formatters'
import { getEffectiveInvoiceStatus } from '../lib/invoice-status'
import { statusOptions, toCents } from '../lib/list-state'

/** A customer with its invoice figures for the active year. */
interface CustomerRow extends Customer {
  invoiceCount: number
  openCents: number
  revenueCents: number
}

const STATUS_LABELS = { active: 'Aktiv', archived: 'Archiviert' }

const router = useRouter()
const toast = useToast()
const { softDelete } = useSoftDelete()

const customers = ref<Customer[]>([])
const invoices = ref<Invoice[]>([])
const loading = ref(false)
const selectedKey = ref<string | number | null>(null)
const sheetOpen = ref(false)
const editing = ref<Customer | null>(null)
const menuOpen = ref(false)

const list = useListState(
  'customers',
  { status: 'active', sort: { key: 'name', dir: 'asc' } },
  { status: STATUS_LABELS }
)

const message = (error: unknown): string => errorMessage(error)

async function load(): Promise<void> {
  loading.value = true
  try {
    const [customerList, invoiceList] = await Promise.all([
      window.api.customers.list(),
      window.api.invoices.list(activeYear.value)
    ])
    customers.value = customerList
    invoices.value = invoiceList
  } catch (error) {
    toast.error(`Kunden konnten nicht geladen werden: ${message(error)}`)
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(activeYear, load)

// Every invoice of the year counts (like the Einnahmen list the count links to); "offen" is
// sent and not yet paid, "Umsatz" is what was invoiced, without drafts and cancellations.
const rows = computed<CustomerRow[]>(() => {
  const stats = new Map<number, { count: number; open: number; revenue: number }>()
  for (const invoice of invoices.value) {
    const entry = stats.get(invoice.customer_id) ?? { count: 0, open: 0, revenue: 0 }
    const cents = toCents(invoice.total)
    const status = getEffectiveInvoiceStatus(invoice)
    entry.count += 1
    if (status === 'sent' || status === 'overdue') entry.open += cents
    if (status === 'sent' || status === 'overdue' || status === 'paid') entry.revenue += cents
    stats.set(invoice.customer_id, entry)
  }
  return customers.value.map((customer) => {
    const entry = stats.get(customer.id)
    return {
      ...customer,
      invoiceCount: entry?.count ?? 0,
      openCents: entry?.open ?? 0,
      revenueCents: entry?.revenue ?? 0
    }
  })
})

const result = list.apply(rows, {
  search: ['name', 'email', 'phone', 'city', 'zip', 'street'],
  status: (row) => (row.is_active ? 'active' : 'archived'),
  sort: {
    name: (row) => row.name,
    city: (row) => row.city,
    invoiceCount: (row) => row.invoiceCount,
    openCents: (row) => row.openCents
  }
})

const columns: LedgerColumn<CustomerRow>[] = [
  { key: 'name', label: 'Name', sortable: true },
  { key: 'city', label: 'Ort', width: '9rem', sortable: true },
  { key: 'invoiceCount', label: 'Rechnungen', width: '7rem', align: 'end', sortable: true },
  { key: 'openCents', label: 'Offen', unit: 'CHF', kind: 'amount', width: '8rem', sortable: true }
]

const selected = computed(() => rows.value.find((row) => row.id === selectedKey.value) ?? null)

const contactFacts = computed(() => {
  const customer = selected.value
  if (!customer) return []
  return [
    { key: 'email', label: 'E-Mail', value: customer.email },
    { key: 'phone', label: 'Telefon', value: customer.phone },
    { key: 'address', label: 'Adresse', value: customerAddress(customer) }
  ]
})

const yearFacts = computed(() => {
  const customer = selected.value
  if (!customer) return []
  return [
    { key: 'invoices', label: 'Rechnungen', value: customer.invoiceCount, numeric: true },
    {
      key: 'open',
      label: 'Offen',
      value: `CHF ${formatAmount(customer.openCents / 100)}`,
      numeric: true
    },
    {
      key: 'revenue',
      label: 'Umsatz',
      value: `CHF ${formatAmount(customer.revenueCents / 100)}`,
      numeric: true
    }
  ]
})

function openCreate(): void {
  editing.value = null
  sheetOpen.value = true
}

function openEdit(customer: Customer): void {
  editing.value = customer
  sheetOpen.value = true
}

async function onSaved(customer: Customer): Promise<void> {
  await load()
  selectedKey.value = customer.id
}

function createInvoice(customer: Customer): void {
  void router.push({ path: '/invoices/new', query: { customer: String(customer.id) } })
}

function showInvoices(customer: Customer): void {
  void router.push({ path: '/invoices', query: { customer: String(customer.id) } })
}

async function setActive(customer: Customer, active: boolean): Promise<void> {
  const update = async (value: boolean): Promise<void> => {
    await window.api.customers.update(customer.id, { is_active: value ? 1 : 0 })
    await load()
  }
  try {
    await update(active)
  } catch (error) {
    toast.error(`Kunde konnte nicht geändert werden: ${message(error)}`)
    return
  }
  toast.show('success', active ? 'Kunde reaktiviert.' : 'Kunde archiviert.', {
    label: 'Rückgängig',
    run: () => update(!active)
  })
}

/** The row after (or else before) the given one, for keeping a selection after it leaves. */
function neighbourOf(id: number): number | null {
  const visible = result.value.visible
  const index = visible.findIndex((row) => row.id === id)
  if (index === -1) return null
  return (visible[index + 1] ?? visible[index - 1])?.id ?? null
}

async function remove(customer: Customer): Promise<void> {
  const next = neighbourOf(customer.id)
  await softDelete({
    run: () => window.api.customers.softDelete(customer.id),
    key: customer.id,
    label: 'Kunde',
    onDone: async () => {
      customers.value = customers.value.filter((row) => row.id !== customer.id)
      if (selectedKey.value === customer.id) selectedKey.value = next
    },
    onRestored: load
  })
}

const menuItems = computed<MenuEntry[]>(() => {
  const customer = selected.value
  if (!customer) return []
  return [
    { label: 'Bearbeiten', icon: PhPencilSimple, onSelect: () => openEdit(customer) },
    customer.is_active
      ? { label: 'Archivieren', icon: PhArchive, onSelect: () => void setActive(customer, false) }
      : {
          label: 'Reaktivieren',
          icon: PhArrowCounterClockwise,
          onSelect: () => void setActive(customer, true)
        },
    { separator: true },
    { label: 'Löschen', icon: PhTrash, danger: true, onSelect: () => void remove(customer) }
  ]
})
</script>

<template>
  <PageShell title="Kunden" fill>
    <template #actions>
      <Button variant="signal" :icon="PhPlus" @click="openCreate">Kunde anlegen</Button>
    </template>

    <LedgerLayout>
      <template #toolbar>
        <ListToolbar
          v-model:search="list.state.search"
          v-model:status="list.state.status"
          :status-options="statusOptions(STATUS_LABELS, result.counts)"
          :chips="list.activeChips"
          :shown="result.visible.length"
          :total="result.total"
          search-placeholder="Name, Ort oder E-Mail"
          @clear="list.reset()"
        />
      </template>

      <LedgerTable
        v-model:sort="list.state.sort"
        v-model:selected-key="selectedKey"
        :columns="columns"
        :rows="result.visible"
        row-key="id"
        label="Kunden"
        :loading="loading"
        @open="openEdit"
        @delete="remove"
      >
        <template #cell-name="{ row }">
          <span class="font-medium">{{ row.name }}</span>
        </template>
        <template #cell-invoiceCount="{ row }">
          <span class="tabular" :class="row.invoiceCount === 0 && 'text-ink-3'">
            {{ row.invoiceCount }}
          </span>
        </template>
        <template #cell-openCents="{ row }">
          <span v-if="row.openCents === 0" class="text-ink-3">–</span>
          <template v-else>{{ formatAmount(row.openCents / 100) }}</template>
        </template>
        <template #empty>
          <EmptyState
            v-if="customers.length === 0"
            title="Noch keine Kunden"
            description="Das Gipfelbuch ist noch leer. Wer sich zuerst einträgt, steht zuoberst."
          >
            <template #drawing><BookDrawing /></template>
          </EmptyState>
          <NoResults v-else @clear="list.reset()" />
        </template>
      </LedgerTable>

      <template #inspector>
        <Inspector v-if="selected" :title="selected.name" @close="selectedKey = null">
          <template #title>
            <span class="flex flex-wrap items-center gap-2">
              {{ selected.name }}
              <StatusPill v-if="!selected.is_active">Archiviert</StatusPill>
            </span>
          </template>
          <template #primary>
            <Button :icon="PhPlus" :disabled="!selected.is_active" @click="createInvoice(selected)">
              Rechnung erstellen
            </Button>
          </template>
          <template #actions>
            <Menu v-model:open="menuOpen" :items="menuItems" align="end">
              <template #trigger>
                <IconButton :icon="PhDotsThree" label="Weitere Aktionen" />
              </template>
            </Menu>
          </template>

          <InspectorSection title="Kontakt">
            <Facts :items="contactFacts" />
          </InspectorSection>

          <InspectorSection :title="`Rechnungen ${activeYear}`">
            <Facts :items="yearFacts">
              <template #value-invoices="{ item }">
                <button
                  v-if="selected.invoiceCount > 0"
                  type="button"
                  class="rounded-xs text-ink underline decoration-line-control underline-offset-2 transition-colors duration-hover ease-out hover:decoration-ink"
                  @click="showInvoices(selected)"
                >
                  {{ item.value }} in Einnahmen zeigen
                </button>
                <template v-else>keine</template>
              </template>
            </Facts>
          </InspectorSection>

          <InspectorSection v-if="selected.notes" title="Notizen">
            <p class="text-small whitespace-pre-line text-ink-2">{{ selected.notes }}</p>
          </InspectorSection>
        </Inspector>
      </template>
    </LedgerLayout>

    <CustomerSheet v-model:open="sheetOpen" :customer="editing" @saved="onSaved" />
  </PageShell>
</template>

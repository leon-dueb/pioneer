<script setup lang="ts">
// Einnahmen › Vorlagen: templates that prefill new invoices. A plain ledger; a template opens in a
// sheet (small record), ⌫ moves it to the trash with an undo.
import { computed, onMounted, ref } from 'vue'
import { PhPlus } from '@phosphor-icons/vue'
import type { Customer, InvoiceTemplateListItem, Project } from '../../../shared/types'
import { useInvoiceTemplates } from '../composables/useInvoiceTemplates'
import { useFeedback } from '../composables/useFeedback'
import { useListState } from '../composables/useListState'
import { useSoftDelete } from '../composables/useSoftDelete'
import { toCents } from '../lib/list-state'
import PageShell from '../components/ui/PageShell.vue'
import LedgerLayout from '../components/ui/LedgerLayout.vue'
import LedgerTable, { type LedgerColumn } from '../components/ui/LedgerTable.vue'
import ListToolbar from '../components/ui/ListToolbar.vue'
import NoResults from '../components/ui/NoResults.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/Button.vue'
import IncomeTabs from '../components/invoices/IncomeTabs.vue'
import TemplateSheet from '../components/invoices/TemplateSheet.vue'
import { errorMessage } from '../lib/error-message'

const { templates, loading, error, load } = useInvoiceTemplates()
const { showError } = useFeedback()
const { softDelete } = useSoftDelete()

const customers = ref<Customer[]>([])
const projects = ref<Project[]>([])
const selectedKey = ref<string | null>(null)
const sheetOpen = ref(false)
const editing = ref<InvoiceTemplateListItem | null>(null)

interface TemplateRow {
  fileName: string
  name: string
  customer: string
  lines: number
  terms: number
  amount: number
  entry: InvoiceTemplateListItem
}

const customerNames = computed(() => new Map(customers.value.map((c) => [c.id, c.name])))

const rows = computed<TemplateRow[]>(() =>
  templates.value.flatMap((entry) => {
    const template = entry.template
    if (!entry.valid || !template) return []
    const customerId = template.defaults.customer_id
    return [
      {
        fileName: entry.fileName,
        name: template.name,
        customer: customerId ? (customerNames.value.get(customerId) ?? 'Unbekannter Kunde') : '',
        lines: template.lineItems.length,
        terms: template.defaults.paymentTermDays,
        amount: template.lineItems.reduce((sum, line) => sum + line.quantity * line.unit_price, 0),
        entry
      }
    ]
  })
)
const invalid = computed(() => templates.value.filter((entry) => !entry.valid))

const list = useListState('invoice-templates', { sort: { key: 'name', dir: 'asc' } })
const result = list.apply(rows, {
  search: ['name', 'customer'],
  amount: (row) => toCents(row.amount),
  sort: {
    name: (row) => row.name,
    customer: (row) => row.customer,
    lines: (row) => row.lines,
    amount: (row) => toCents(row.amount)
  }
})

const columns: LedgerColumn<TemplateRow>[] = [
  { key: 'name', label: 'Name', sortable: true },
  { key: 'customer', label: 'Kunde', sortable: true },
  { key: 'lines', label: 'Positionen', width: '7rem', align: 'end', sortable: true },
  {
    key: 'terms',
    label: 'Zahlungsfrist',
    width: '8rem',
    align: 'end',
    value: (row) => `${row.terms} Tage`
  },
  {
    key: 'amount',
    label: 'Betrag',
    unit: 'CHF',
    kind: 'amount',
    width: '8rem',
    sortable: true,
    value: (row) => toCents(row.amount)
  }
]

function openSheet(entry: InvoiceTemplateListItem | null): void {
  editing.value = entry
  sheetOpen.value = true
}

async function onSaved(fileName: string): Promise<void> {
  await load()
  selectedKey.value = fileName
}

async function deleteTemplate(entry: InvoiceTemplateListItem): Promise<void> {
  sheetOpen.value = false
  const index = result.value.visible.findIndex((row) => row.fileName === entry.fileName)
  const neighbour = result.value.visible[index + 1] ?? result.value.visible[index - 1] ?? null
  await softDelete({
    run: () => window.api.invoiceTemplates.delete(entry.fileName),
    key: entry.fileName,
    label: `Vorlage «${entry.template?.name ?? entry.fileName}»`,
    onDone: async () => {
      await load()
      selectedKey.value = neighbour?.fileName ?? null
    },
    onRestored: load
  })
}

onMounted(async () => {
  try {
    ;[projects.value, customers.value] = await Promise.all([
      window.api.settings.getProjects(),
      window.api.customers.list()
    ])
  } catch (e) {
    showError(`Kunden und Projekte konnten nicht geladen werden: ${errorMessage(e)}`)
  }
})
</script>

<template>
  <PageShell title="Einnahmen" fill>
    <template #tabs>
      <IncomeTabs />
    </template>
    <template #actions>
      <Button variant="signal" :icon="PhPlus" @click="openSheet(null)">Vorlage erstellen</Button>
    </template>

    <LedgerLayout>
      <template #toolbar>
        <ListToolbar
          v-model:search="list.state.search"
          :chips="list.activeChips"
          :shown="result.visible.length"
          :total="result.total"
          search-placeholder="Name, Kunde, Betrag"
          @clear="list.reset()"
        />
        <p
          v-if="invalid.length > 0"
          class="rounded-sm bg-caution-wash px-3 py-2 text-small text-caution"
          role="status"
        >
          {{
            invalid.length === 1
              ? 'Eine Vorlagendatei lässt sich nicht lesen:'
              : `${invalid.length} Vorlagendateien lassen sich nicht lesen:`
          }}
          <template v-for="(entry, index) in invalid" :key="entry.fileName">
            {{ index > 0 ? '; ' : '' }}<span class="font-mono">{{ entry.fileName }}</span> ({{
              entry.error
            }})
          </template>
        </p>
      </template>

      <LedgerTable
        v-model:sort="list.state.sort"
        v-model:selected-key="selectedKey"
        :columns="columns"
        :rows="result.visible"
        row-key="fileName"
        label="Vorlagen"
        :loading="loading"
        @open="openSheet($event.entry)"
        @delete="deleteTemplate($event.entry)"
      >
        <template #cell-name="{ row }">
          <button
            type="button"
            class="max-w-full truncate text-left text-ink hover:underline"
            tabindex="-1"
            @click="openSheet(row.entry)"
          >
            {{ row.name }}
          </button>
        </template>
        <template #cell-customer="{ row }">
          <span :class="row.customer ? 'text-ink-2' : 'text-ink-3'">
            {{ row.customer || 'Kein Kunde' }}
          </span>
        </template>
        <template #empty>
          <div v-if="error" class="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p class="text-body text-ink-2">Vorlagen konnten nicht geladen werden: {{ error }}</p>
            <Button size="sm" @click="load">Erneut laden</Button>
          </div>
          <EmptyState
            v-else-if="result.total === 0"
            title="Noch keine Vorlagen."
            description="Wer jeden Monat dieselbe Rechnung schreibt, schreibt sie besser nur einmal."
          >
            <Button @click="openSheet(null)">Vorlage erstellen</Button>
          </EmptyState>
          <NoResults v-else @clear="list.reset()" />
        </template>
      </LedgerTable>
    </LedgerLayout>

    <TemplateSheet
      v-model:open="sheetOpen"
      :entry="editing"
      :customers="customers"
      :projects="projects"
      @saved="onSaved"
      @delete="deleteTemplate"
    />
  </PageShell>
</template>

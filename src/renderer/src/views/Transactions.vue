<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { PhPlus, PhPaperclip, PhReceipt, PhMagnifyingGlass, PhX } from '@phosphor-icons/vue'
import { useRoute, useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import type { PaymentStatus, Settings, Category, Project, Transaction } from '../../../shared/types'
import { formatCurrency, formatTransactionType, transactionTypeColor } from '../lib/formatters'
import TransactionDialog from '../components/transactions/TransactionDialog.vue'
import TransactionDetailPanel from '../components/transactions/TransactionDetailPanel.vue'
import SidePanel from '../components/ui/SidePanel.vue'
import InlineSelect from '../components/ui/InlineSelect.vue'
import DataTable from '../components/ui/DataTable.vue'
import Badge from '../components/ui/Badge.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/button/Button.vue'
import PageHeader from '../components/PageHeader.vue'
import type { Column } from '../components/ui/DataTable.vue'
import type { InlineSelectOption } from '../components/ui/InlineSelect.vue'

const { transactions, loading, upsertLocal, removeLocal } = useTransactions(activeYear)
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()
const route = useRoute()
const router = useRouter()

const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

// Filters
const filterType = ref<string>('')
// Secondary filters
const filterCategory = ref<string>('')
const filterAccount = ref<string>('')
const filterProject = ref<string>('')
const filterSearch = ref<string>('')
const filterHasReceipt = ref<boolean>(false)
const filterMonth = ref<string>('')

const isDialogOpen = ref(false)
const editingTransaction = ref<Partial<Transaction> | null>(null)

const monthOptions = [
  { value: '01', label: 'Januar' },  { value: '02', label: 'Februar' },
  { value: '03', label: 'März' },    { value: '04', label: 'April' },
  { value: '05', label: 'Mai' },     { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },    { value: '08', label: 'August' },
  { value: '09', label: 'September' }, { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' }, { value: '12', label: 'Dezember' },
]

onMounted(async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  categories.value = await window.api.settings.getActiveCategories()
  projects.value = await window.api.settings.getActiveProjects()

  if (route.query.create === '1') {
    const type = typeof route.query.type === 'string' ? route.query.type : undefined
    const routeByType: Record<string, string> = {
      income: '/buchung/rechnung/neu',
      expense: '/buchung/ausgabe/neu',
      private: '/buchung/privat/neu',
      private_einlage: '/buchung/privat/neu',
      private_entnahme: '/buchung/privat/neu',
    }
    await router.replace({
      path: type ? (routeByType[type] || '/buchung/neu') : '/buchung/neu',
      query: {
        source: 'transactions',
      },
    })
  }
})

const isPrivateType = (t: Transaction) =>
  t.type === 'private_einlage' || t.type === 'private_entnahme'

const filteredTransactions = computed(() => {
  return transactions.value.filter((t) => {
    if (filterType.value === 'private') {
      if (!isPrivateType(t)) return false
    } else if (filterType.value && t.type !== filterType.value) {
      return false
    }
    if (filterCategory.value && t.category_name !== filterCategory.value) return false
    if (filterAccount.value && t.account_name !== filterAccount.value) return false
    if (filterProject.value && t.project_id !== filterProject.value) return false
    if (filterHasReceipt.value && !t.file_path) return false
    if (filterMonth.value && !t.date.startsWith(`${activeYear.value}-${filterMonth.value}`)) return false
    if (filterSearch.value) {
      const search = filterSearch.value.toLowerCase()
      const desc = t.description?.toLowerCase() || ''
      const notes = t.notes?.toLowerCase() || ''
      if (!desc.includes(search) && !notes.includes(search)) return false
    }
    return true
  })
})

const paidSum = computed(() => {
  let income = 0, expenses = 0
  for (const t of filteredTransactions.value) {
    const isPaid = t.payment_status == null || t.payment_status === 'paid'
    if (!isPaid) continue
    if (t.type === 'income') income += t.amount
    else if (t.type === 'expense') expenses += (t.amount * t.business_use_percent) / 100
  }
  return { income, expenses }
})

const tableData = computed(() =>
  filteredTransactions.value.map((t) => ({
    ...t,
    _projectName: projects.value.find((p) => p.id === t.project_id)?.name || null,
  } as Record<string, unknown>))
)

const hasSecondaryFilters = computed(
  () =>
    filterType.value ||
    filterCategory.value ||
    filterAccount.value ||
    filterProject.value ||
    filterSearch.value ||
    filterHasReceipt.value ||
    filterMonth.value
)

const resetSecondaryFilters = () => {
  filterType.value = ''
  filterCategory.value = ''
  filterAccount.value = ''
  filterProject.value = ''
  filterSearch.value = ''
  filterHasReceipt.value = false
  filterMonth.value = ''
}

const amountEffective = (t: Transaction) => t.amount * (t.business_use_percent / 100)

const getMissingAmountTooltip = (t: Transaction) => {
  if (t.business_use_percent < 100 && t.type === 'expense') {
    return `Privatanteil: ${100 - t.business_use_percent}%, Effektiv fürs Geschäft: ${formatCurrency(amountEffective(t))}`
  }
  return ''
}

const sanitizeFilePart = (value: string) => {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .replace(/\s+/g, '_')
  return cleaned || 'Beleg'
}

const openCreatePage = async () => {
  await router.push({ path: '/buchung/neu', query: { source: 'transactions' } })
}

const openEditDialog = (row: Record<string, unknown>) => {
  editingTransaction.value = Object.assign({}, row as unknown as Transaction)
  isDialogOpen.value = true
}

const handleSaveTransaction = async (params: any) => {
  if (params.action === 'delete' && params.id) {
    const shouldDelete = await dialog.confirm({
      title: 'Buchung löschen',
      message: 'Bist du sicher, dass du diese Buchung löschen möchtest?',
      confirmText: 'Löschen',
      cancelText: 'Abbrechen',
      variant: 'danger',
    })
    if (!shouldDelete) return

    await window.api.transactions.softDelete(params.id)
    removeLocal(params.id)
    isDialogOpen.value = false
    showInfo('Buchung wurde gelöscht.')
    return
  }

  const filePathToSave = params._filePathToSave as string | null | undefined
  const fileNameToSave = params._fileNameToSave as string | undefined
  const fileBase64ToSave = params._fileBase64ToSave as string | undefined
  delete params._filePathToSave
  delete params._fileNameToSave
  delete params._fileBase64ToSave

  if (filePathToSave || fileBase64ToSave) {
    const extSource = filePathToSave || fileNameToSave || 'receipt.bin'
    const extPart = extSource.split('.').pop() || 'bin'
    const ext = extPart.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
    const safeDesc = sanitizeFilePart(params.description || 'Beleg')
    const nextNumber = await window.api.transactions.getNextReceiptNumber(activeYear.value)
    const seq = String(nextNumber).padStart(3, '0')
    const formatStr = `REC-${activeYear.value}-${seq}_${safeDesc}.${ext}`

    let relativePath: string

    if (filePathToSave) {
      relativePath = await window.api.transactions.saveReceipt(
        filePathToSave,
        activeYear.value,
        formatStr
      )
    } else if (fileBase64ToSave) {
      relativePath = await window.api.transactions.saveReceiptBuffer(
        fileBase64ToSave,
        activeYear.value,
        formatStr
      )
    } else {
      throw new Error('Beleg konnte nicht gespeichert werden.')
    }

    params.file_path = relativePath
    showSuccess(`Beleg gespeichert unter ${relativePath}`)
  }

  if (params.id) {
    const updated = await window.api.transactions.update(params.id, params)
    upsertLocal(updated)
  } else {
    const created = await window.api.transactions.create(params)
    upsertLocal(created)
  }

  isDialogOpen.value = false
  if (!filePathToSave) {
    showSuccess('Buchung gespeichert.')
  }
}

const openReceipt = async (relativePath: string) => {
  try {
    await window.api.transactions.openReceipt(relativePath)
    showInfo(`Beleg geöffnet: ${relativePath}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Beleg konnte nicht geöffnet werden: ${message}`)
  }
}

const selectedRow = ref<Record<string, unknown> | null>(null)
const isPanelOpen = ref(false)

const openDetail = (row: Record<string, unknown>) => {
  selectedRow.value = row
  isPanelOpen.value = true
}

const handlePanelEdit = (row: Record<string, unknown>) => {
  isPanelOpen.value = false
  openEditDialog(row)
}

const paymentStatusOptions: InlineSelectOption[] = [
  { value: 'paid',    label: 'Bezahlt',     variant: 'success' },
  { value: 'to_pay',  label: 'Zu bezahlen', variant: 'warning' },
  { value: 'overdue', label: 'Überfällig',  variant: 'danger'  },
]

async function updatePaymentStatus(id: number, val: string) {
  const updated = await window.api.transactions.update(id, { payment_status: val as PaymentStatus })
  upsertLocal(updated)
}

const categoryOptions = computed(() => [
  { value: '', label: '—', variant: 'neutral' as const },
  ...categories.value.map((c) => ({ value: c.name, label: c.name, variant: 'info' as const })),
])

const projectOptions = computed(() => [
  { value: '', label: '—', variant: 'neutral' as const },
  ...projects.value.map((p) => ({ value: p.id, label: p.name, variant: 'neutral' as const })),
])

async function updateCategory(id: number, val: string) {
  const updated = await window.api.transactions.update(id, { category_name: val || null })
  upsertLocal(updated)
}

async function updateProject(id: number, val: string) {
  const updated = await window.api.transactions.update(id, { project_id: val || null })
  upsertLocal(updated)
}

const columns: Column[] = [
  { key: 'description', label: 'Beschreibung' },
  { key: 'date',        label: 'Datum' },
  { key: 'type',        label: 'Typ' },
  { key: 'category',    label: 'Kategorie' },
  { key: 'account',     label: 'Konto' },
  { key: 'status',      label: 'Status' },
  { key: 'amount',      label: 'Betrag', align: 'right' },
  { key: 'receipt',     label: 'Beleg', align: 'center' },
]
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-6xl mx-auto space-y-4">
    <PageHeader
      title="Alle Buchungen"
      :subtitle="`${activeYear}`"
    >
      <template #actions>
        <Button variant="primary" @click="openCreatePage">
          <PhPlus :size="16" aria-hidden="true" />
          Buchung erfassen
        </Button>
      </template>
    </PageHeader>

    <!-- Search + filters -->
    <div class="space-y-4">
      <!-- Search -->
      <div class="relative">
        <PhMagnifyingGlass
          :size="15"
          class="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
          aria-hidden="true"
        />
        <input
          v-model="filterSearch"
          type="text"
          placeholder="Buchungen suchen — Beschreibung oder Notizen…"
          class="h-9 w-full rounded-lg pl-9 pr-9 text-sm bg-bg-surface border border-border focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent placeholder:text-text-muted transition-colors text-text-primary"
        />
        <button
          v-if="filterSearch"
          @click="filterSearch = ''"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors"
          aria-label="Suche löschen"
        >
          <PhX :size="14" />
        </button>
      </div>

      <!-- Compact secondary filters -->
      <div class="flex items-center gap-2 flex-wrap">
        <select
          v-model="filterType"
          class="filter-select"
          :class="filterType ? 'filter-select--active' : ''"
          aria-label="Nach Typ filtern"
        >
          <option value="">Typ</option>
          <option value="income">Einnahmen</option>
          <option value="expense">Ausgaben</option>
          <option value="capital_expenditure">Investitionen</option>
          <option value="private">Privatbuchungen</option>
        </select>

        <select
          v-model="filterMonth"
          class="filter-select"
          :class="filterMonth ? 'filter-select--active' : ''"
          aria-label="Nach Monat filtern"
        >
          <option value="">Monat</option>
          <option v-for="m in monthOptions" :key="m.value" :value="m.value">{{ m.label }}</option>
        </select>

        <select
          v-model="filterCategory"
          class="filter-select"
          :class="filterCategory ? 'filter-select--active' : ''"
          aria-label="Nach Kategorie filtern"
        >
          <option value="">Kategorie</option>
          <option v-for="cat in categories" :key="cat.name" :value="cat.name">{{ cat.name }}</option>
        </select>

        <select
          v-model="filterAccount"
          class="filter-select"
          :class="filterAccount ? 'filter-select--active' : ''"
          aria-label="Nach Konto filtern"
        >
          <option value="">Konto</option>
          <option v-for="acc in accounts" :key="acc.name" :value="acc.name">{{ acc.name }}</option>
        </select>

        <select
          v-model="filterProject"
          class="filter-select"
          :class="filterProject ? 'filter-select--active' : ''"
          aria-label="Nach Projekt filtern"
        >
          <option value="">Projekt</option>
          <option v-for="proj in projects" :key="proj.id" :value="proj.id">{{ proj.name }}</option>
        </select>

        <button
          @click="filterHasReceipt = !filterHasReceipt"
          class="filter-toggle"
          :class="filterHasReceipt ? 'filter-toggle--active' : ''"
          aria-label="Nur Buchungen mit Beleg anzeigen"
        >
          <PhPaperclip :size="13" aria-hidden="true" />
          Mit Beleg
        </button>

        <button
          v-if="hasSecondaryFilters"
          @click="resetSecondaryFilters"
          class="flex items-center gap-1 h-8 px-2.5 text-sm rounded-lg text-text-muted hover:text-text-primary transition-colors"
          aria-label="Alle Filter zurücksetzen"
        >
          <PhX :size="13" aria-hidden="true" />
          Zurücksetzen
        </button>
      </div>
    </div>

    <!-- Table container -->
    <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col">
      <!-- Empty: no transactions at all -->
      <EmptyState
        v-if="!loading && transactions.length === 0"
        :icon="PhReceipt"
        title="Noch keine Buchungen"
        :description="`Für ${activeYear} wurden noch keine Buchungen erfasst.`"
      >
        <Button variant="primary" @click="openCreatePage">
          <PhPlus :size="16" aria-hidden="true" />
          Erste Buchung erfassen
        </Button>
      </EmptyState>

      <!-- Empty: filters have no results -->
      <EmptyState
        v-else-if="!loading && filteredTransactions.length === 0"
        :icon="PhMagnifyingGlass"
        title="Keine Treffer"
        description="Für die gewählten Filter gibt es keine Buchungen."
      >
        <Button variant="secondary" @click="resetSecondaryFilters()">
          Alle Filter zurücksetzen
        </Button>
      </EmptyState>

      <!-- Table -->
      <div v-else class="overflow-auto flex-1 flex flex-col">
        <DataTable
          :columns="columns"
          :data="tableData"
          :loading="loading"
          row-key="id"
          empty-text="Keine Buchungen vorhanden."
          @row-click="openDetail"
        >
          <template #cell-date="{ row }">
            <span class="text-sm text-text-secondary tabular-nums whitespace-nowrap">
              {{ row.date as string }}
            </span>
          </template>

          <template #cell-type="{ row }">
            <Badge :variant="transactionTypeColor[row.type as string]">
              {{ formatTransactionType(row.type as string) }}
            </Badge>
          </template>

          <template #cell-category="{ row }">
            <div class="flex flex-col gap-1" @click.stop>
              <InlineSelect
                :model-value="(row.category_name as string) ?? ''"
                :options="categoryOptions"
                @update:model-value="(v) => updateCategory(row.id as number, v)"
              />
              <InlineSelect
                :model-value="(row.project_id as string) ?? ''"
                :options="projectOptions"
                @update:model-value="(v) => updateProject(row.id as number, v)"
              />
            </div>
          </template>

          <template #cell-account="{ row }">
            <div class="flex items-center gap-2">
              <span class="text-sm text-text-primary">{{ (row.account_name as string) || '—' }}</span>
              <Badge v-if="row.account_type === 'private'" variant="neutral">Privat</Badge>
            </div>
          </template>

          <template #cell-description="{ row }">
            <div class="flex flex-col">
              <span
                class="text-sm text-text-primary font-medium truncate max-w-[200px]"
                :title="(row.description as string) || ''"
              >
                {{ (row.description as string) || '—' }}
              </span>
              <span
                v-if="row.notes"
                class="text-xs text-text-muted truncate max-w-[200px]"
                :title="row.notes as string"
              >
                {{ row.notes as string }}
              </span>
            </div>
          </template>

          <template #cell-status="{ row }">
            <InlineSelect
              v-if="['expense','capital_expenditure'].includes(row.type as string)"
              :model-value="(row.payment_status as string) ?? 'paid'"
              :options="paymentStatusOptions"
              @update:model-value="(v) => updatePaymentStatus(row.id as number, v)"
            />
            <span v-else class="text-text-muted">—</span>
          </template>

          <template #cell-amount="{ row }">
            <div class="flex flex-col items-end">
              <span class="text-sm font-medium tabular-nums text-text-primary">
                {{ formatCurrency(row.amount as number) }}
              </span>
              <span
                v-if="(row.business_use_percent as number) < 100 && row.type === 'expense'"
                class="text-xs text-text-muted tabular-nums mt-0.5"
                :title="getMissingAmountTooltip(row as unknown as Transaction)"
              >
                {{ row.business_use_percent as number }}% geschäftl.
              </span>
            </div>
          </template>

          <template #cell-receipt="{ row }">
            <button
              v-if="row.file_path"
              class="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="Beleg öffnen"
              @click.stop="openReceipt(row.file_path as string)"
              :aria-label="`Beleg öffnen: ${row.file_path as string}`"
            >
              <PhPaperclip :size="16" aria-hidden="true" />
            </button>
            <span v-else class="text-text-muted">—</span>
          </template>
        </DataTable>

        <!-- Sum footer -->
        <div
          v-if="tableData.length > 0"
          class="border-t border-border-subtle flex items-center gap-4 px-4 py-2.5 text-sm bg-bg-elevated shrink-0 mt-auto"
        >
          <span class="text-text-muted text-xs">{{ filteredTransactions.length }} Buchungen (bezahlt)</span>
          <span v-if="paidSum.income > 0" class="flex items-center gap-1.5 ml-auto">
            <span class="text-text-muted text-xs">Einnahmen</span>
            <span class="font-medium tabular-nums text-text-primary">{{ formatCurrency(paidSum.income) }}</span>
          </span>
          <span v-if="paidSum.expenses > 0" class="flex items-center gap-1.5" :class="paidSum.income === 0 ? 'ml-auto' : ''">
            <span class="text-text-muted text-xs">Ausgaben</span>
            <span class="font-medium tabular-nums text-text-primary">{{ formatCurrency(paidSum.expenses) }}</span>
          </span>
        </div>
      </div>
    </div>

    <!-- Dialog -->
    <TransactionDialog
      v-if="isDialogOpen"
      :transaction="editingTransaction"
      :accounts="accounts"
      :categories="categories"
      :projects="projects"
      :active-year="activeYear"
      @close="isDialogOpen = false"
      @save="handleSaveTransaction"
    />

    <!-- Detail Panel -->
    <SidePanel
      :open="isPanelOpen"
      title="Buchung"
      @close="isPanelOpen = false"
    >
      <TransactionDetailPanel
        v-if="selectedRow"
        :transaction="selectedRow"
        @close="isPanelOpen = false"
        @edit="handlePanelEdit"
        @deleted="removeLocal($event)"
      />
    </SidePanel>
  </div>
</template>

<style scoped>
.filter-select {
  height: 32px;
  padding: 0 28px 0 10px;
  font-size: 0.8125rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background-color: var(--bg-surface);
  color: var(--text-secondary);
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b6b6b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
  background-position: right 6px center;
  background-repeat: no-repeat;
  background-size: 14px;
  transition: border-color 0.1s, color 0.1s, background-color 0.1s;
  outline: none;
}

.filter-select:hover {
  border-color: var(--border-strong, var(--border));
  color: var(--text-primary);
}

.filter-select:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}

.filter-select--active {
  border-color: var(--accent);
  background-color: var(--accent-bg);
  color: var(--accent);
  background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%235271ff' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
}

.filter-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 12px;
  font-size: 0.8125rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background-color: var(--bg-surface);
  color: var(--text-secondary);
  cursor: pointer;
  transition: border-color 0.1s, color 0.1s, background-color 0.1s;
  white-space: nowrap;
}

.filter-toggle:hover {
  border-color: var(--border-strong, var(--border));
  color: var(--text-primary);
}

.filter-toggle--active {
  border-color: var(--accent);
  background-color: var(--accent-bg);
  color: var(--accent);
}
</style>

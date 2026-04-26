<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { PhFilePlus, PhPaperclip, PhWallet } from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useTransactionStatusQuickEdit } from '../composables/useTransactionStatusQuickEdit'
import { useMinWidth } from '../composables/useMinWidth'
import type { Category, Project, Settings } from '../../../shared/types'
import { formatCurrency } from '../lib/formatters'
import BookingRowItem from '../components/transactions/BookingRowItem.vue'
import DataTable from '../components/ui/DataTable.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/button/Button.vue'
import SearchFilterBar from '../components/ui/SearchFilterBar.vue'
import PageHeader from '../components/PageHeader.vue'
import TransactionDetailPanel from '../components/transactions/TransactionDetailPanel.vue'
import ResponsiveListDetail from '../components/ui/ResponsiveListDetail.vue'
import type { Column } from '../components/ui/DataTable.vue'

const router = useRouter()
const { transactions, loading, upsertLocal, removeLocal } = useTransactions(activeYear)
const isWideDetail = useMinWidth(1440)
const { isStatusSaving, updateRowStatus } = useTransactionStatusQuickEdit(upsertLocal)

const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

const filterCategory = ref('')
const filterAccount = ref('')
const filterProject = ref('')
const filterSearch = ref('')
const filterHasReceipt = ref(false)
const filterPaymentStatus = ref('')

const selectedRow = ref<Record<string, unknown> | null>(null)
const isPanelOpen = ref(false)

onMounted(async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  categories.value = await window.api.settings.getActiveCategories()
  projects.value = await window.api.settings.getActiveProjects()
})

const expenses = computed(() =>
  transactions.value.filter((entry) => entry.type === 'expense' || entry.type === 'capital_expenditure')
)

const filteredExpenses = computed(() =>
  expenses.value.filter((entry) => {
    if (filterCategory.value && entry.category_name !== filterCategory.value) return false
    if (filterAccount.value && entry.account_name !== filterAccount.value) return false
    if (filterProject.value && entry.project_id !== filterProject.value) return false
    if (filterHasReceipt.value && !entry.file_path) return false
    if (filterPaymentStatus.value) {
      const status = entry.payment_status ?? 'paid'
      if (status !== filterPaymentStatus.value) return false
    }

    if (filterSearch.value.trim()) {
      const search = filterSearch.value.toLowerCase()
      const desc = entry.description?.toLowerCase() || ''
      const notes = entry.notes?.toLowerCase() || ''
      if (!desc.includes(search) && !notes.includes(search)) return false
    }

    return true
  })
)

const tableData = computed(() =>
  filteredExpenses.value.map((entry) => ({
    ...entry,
    _projectName: projects.value.find((project) => project.id === entry.project_id)?.name || null,
  } as Record<string, unknown>))
)

const paidMetrics = computed(() => {
  const paid = filteredExpenses.value.filter((e) => e.payment_status == null || e.payment_status === 'paid')
  const paidCount = paid.length
  const total = paid.reduce((sum, e) => sum + e.amount, 0)
  return { paidCount, total }
})

const hasFilters = computed(
  () =>
    !!filterCategory.value ||
    !!filterAccount.value ||
    !!filterProject.value ||
    !!filterSearch.value.trim() ||
    filterHasReceipt.value ||
    !!filterPaymentStatus.value
)

const resetFilters = () => {
  filterCategory.value = ''
  filterAccount.value = ''
  filterProject.value = ''
  filterSearch.value = ''
  filterHasReceipt.value = false
  filterPaymentStatus.value = ''
}

const openCreateExpense = async () => {
  await router.push('/expenses/new')
}

const openDetail = (row: Record<string, unknown>) => {
  selectedRow.value = row
  if (!isWideDetail.value) {
    isPanelOpen.value = true
  }
}

watch([tableData, isWideDetail], ([rows, wide]) => {
  if (rows.length === 0) {
    selectedRow.value = null
    isPanelOpen.value = false
    return
  }

  const selectedId = selectedRow.value?.id as number | undefined
  const stillExists = typeof selectedId === 'number' && rows.some((row) => row.id === selectedId)

  if (!stillExists) {
    selectedRow.value = rows[0]
  }

  if (wide) {
    isPanelOpen.value = false
  }
}, { immediate: true })

const columns: Column[] = [{ key: 'item', label: 'Ausgabe' }]

const handlePanelUpdated = (row: Record<string, unknown>) => {
  upsertLocal(row as any)
}
</script>

<template>
  <div class="h-full w-full flex flex-col p-8 space-y-4">
    <PageHeader title="Ausgaben" :subtitle="`${activeYear}`">
      <template #actions>
        <Button variant="primary" class="md:min-w-[220px]" @click="openCreateExpense">
          <PhFilePlus :size="16" aria-hidden="true" />
          Neue Ausgabe
        </Button>
      </template>
    </PageHeader>

    <SearchFilterBar
      v-model="filterSearch"
      placeholder="Suche"
      :has-active-filters="hasFilters"
      :default-collapsed="true"
      @reset="resetFilters"
    >
      <template #filters>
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
          <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
        </select>

        <select
          v-model="filterPaymentStatus"
          class="filter-select"
          :class="filterPaymentStatus ? 'filter-select--active' : ''"
          aria-label="Nach Zahlungsstatus filtern"
        >
          <option value="">Status</option>
          <option value="open">Offen</option>
          <option value="to_pay">Zu bezahlen</option>
          <option value="overdue">Ueberfaellig</option>
          <option value="paid">Bezahlt</option>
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
      </template>
    </SearchFilterBar>

    <ResponsiveListDetail
      :is-wide="isWideDetail"
      :panel-open="isPanelOpen"
      panel-title="Ausgabe"
      desktop-title="Ausgabendetails"
      :has-selection="!!selectedRow"
      empty-text="Waehle eine Ausgabe aus, um die Details zu sehen."
      @close-panel="isPanelOpen = false"
    >
      <template #list>
        <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col min-h-0">
          <EmptyState
            v-if="!loading && expenses.length === 0"
            :icon="PhWallet"
            title="Keine Ausgaben vorhanden"
            :description="`Fuer ${activeYear} wurden noch keine Ausgaben erfasst.`"
          >
            <Button variant="primary" @click="openCreateExpense">
              <PhFilePlus :size="16" aria-hidden="true" />
              Erste Ausgabe erfassen
            </Button>
          </EmptyState>

          <EmptyState
            v-else-if="!loading && filteredExpenses.length === 0"
            :icon="PhWallet"
            title="Keine Treffer"
            description="Die Filter liefern aktuell keine Ausgaben."
          >
            <Button variant="secondary" @click="resetFilters">Filter zuruecksetzen</Button>
          </EmptyState>

          <div v-else class="overflow-auto flex-1 flex flex-col">
            <DataTable
              :columns="columns"
              :data="tableData"
              :loading="loading"
              row-key="id"
              empty-text="Keine Ausgaben vorhanden."
              @row-click="openDetail"
            >
              <template #cell-item="{ row }">
                <BookingRowItem
                  :row="row as Record<string, unknown>"
                  :status-editable="true"
                  :status-loading="isStatusSaving(row.id as number)"
                  @status-change="updateRowStatus(row as Record<string, unknown>, $event)"
                />
              </template>
            </DataTable>

            <div
              v-if="tableData.length > 0"
              class="border-t border-border-subtle flex items-center gap-4 px-4 py-2.5 text-sm bg-bg-elevated shrink-0 mt-auto"
            >
              <span class="text-text-muted text-xs">{{ paidMetrics.paidCount }} Ausgaben (bezahlt)</span>
              <span class="flex items-center gap-1.5 ml-auto">
                <span class="text-text-muted text-xs">Total</span>
                <span class="font-medium tabular-nums text-text-primary">{{ formatCurrency(paidMetrics.total) }}</span>
              </span>
            </div>
          </div>
        </div>
      </template>

      <template #desktop-detail>
        <TransactionDetailPanel
          v-if="selectedRow"
          :transaction="selectedRow"
          :categories="categories"
          :projects="projects"
          edit-route-base="expenses"
          @deleted="removeLocal($event)"
          @updated="handlePanelUpdated"
        />
      </template>

      <template #mobile-detail>
        <TransactionDetailPanel
          v-if="selectedRow"
          :transaction="selectedRow"
          :categories="categories"
          :projects="projects"
          edit-route-base="expenses"
          @close="isPanelOpen = false"
          @deleted="removeLocal($event)"
          @updated="handlePanelUpdated"
        />
      </template>
    </ResponsiveListDetail>
  </div>
</template>

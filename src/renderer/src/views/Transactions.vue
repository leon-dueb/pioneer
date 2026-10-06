<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { PhPlus, PhPaperclip, PhReceipt } from '@phosphor-icons/vue'
import { useRoute, useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useTransactionStatusQuickEdit } from '../composables/useTransactionStatusQuickEdit'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import { useMinWidth } from '../composables/useMinWidth'
import type { Settings, Category, Project, Transaction } from '../../../shared/types'
import { formatCurrency } from '../lib/formatters'
import TransactionDialog from '../components/transactions/TransactionDialog.vue'
import TransactionDetailPanel from '../components/transactions/TransactionDetailPanel.vue'
import BookingRowItem from '../components/transactions/BookingRowItem.vue'
import DataTable from '../components/ui/DataTable.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/button/Button.vue'
import PageHeader from '../components/PageHeader.vue'
import SearchFilterBar from '../components/ui/SearchFilterBar.vue'
import FilterSelect from '../components/ui/FilterSelect.vue'
import ResponsiveListDetail from '../components/ui/ResponsiveListDetail.vue'
import type { Column } from '../components/ui/DataTable.vue'

const { transactions, loading, upsertLocal, removeLocal } = useTransactions(activeYear)
const { showInfo, showSuccess, showError } = useFeedback()
const dialog = useDialog()
const route = useRoute()
const router = useRouter()
const isWideDetail = useMinWidth(1440)

const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

const filterType = ref<string>('')
const filterCategory = ref<string>('')
const filterAccount = ref<string>('')
const filterProject = ref<string>('')
const filterSearch = ref<string>('')
const filterHasReceipt = ref<boolean>(false)
const filterMonth = ref<string>('')

const isDialogOpen = ref(false)
const editingTransaction = ref<Partial<Transaction> | null>(null)

const monthOptions = [
  { value: '01', label: 'Januar' },
  { value: '02', label: 'Februar' },
  { value: '03', label: 'März' },
  { value: '04', label: 'April' },
  { value: '05', label: 'Mai' },
  { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Dezember' }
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
      private_entnahme: '/buchung/privat/neu'
    }
    await router.replace({
      path: type ? routeByType[type] || '/buchung/neu' : '/buchung/neu',
      query: {
        source: 'transactions'
      }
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
    if (filterMonth.value && !t.date.startsWith(`${activeYear.value}-${filterMonth.value}`))
      return false
    if (filterSearch.value) {
      const search = filterSearch.value.toLowerCase()
      const desc = t.description?.toLowerCase() || ''
      const notes = t.notes?.toLowerCase() || ''
      if (!desc.includes(search) && !notes.includes(search)) return false
    }
    return true
  })
})

const paidMetrics = computed(() => {
  let paidCount = 0
  let income = 0
  let expenses = 0

  for (const t of filteredTransactions.value) {
    const isPaid = t.payment_status == null || t.payment_status === 'paid'
    if (!isPaid) continue

    paidCount += 1
    if (t.type === 'income') {
      income += t.amount
    } else if (t.type === 'expense' || t.type === 'capital_expenditure') {
      expenses += t.amount
    }
  }

  return { paidCount, income, expenses }
})

const tableData = computed(() =>
  filteredTransactions.value.map(
    (t) =>
      ({
        ...t,
        _projectName: projects.value.find((p) => p.id === t.project_id)?.name || null
      }) as Record<string, unknown>
  )
)

const hasSecondaryFilters = computed(
  () =>
    !!filterType.value ||
    !!filterCategory.value ||
    !!filterAccount.value ||
    !!filterProject.value ||
    !!filterSearch.value ||
    filterHasReceipt.value ||
    !!filterMonth.value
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
  try {
    if (params.action === 'delete' && params.id) {
      const shouldDelete = await dialog.confirm({
        title: 'Buchung löschen',
        message: 'Bist du sicher, dass du diese Buchung löschen möchtest?',
        confirmText: 'Löschen',
        cancelText: 'Abbrechen',
        variant: 'danger'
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

    let receiptSaved = false

    if (fileBase64ToSave) {
      // A file was already dropped into the DropZone — persist its actual
      // content via IPC instead of forcing a redundant native file picker.
      const safeDesc = sanitizeFilePart(params.description || 'Beleg')
      const nextNumber = await window.api.transactions.getNextReceiptNumber(activeYear.value)
      const seq = String(nextNumber).padStart(3, '0')
      const baseName = `REC-${activeYear.value}-${seq}_${safeDesc}`
      const ext = (fileNameToSave?.split('.').pop() || 'bin').toLowerCase()

      const relativePath = await window.api.transactions.saveReceiptBuffer(
        activeYear.value,
        baseName,
        {
          base64: fileBase64ToSave,
          ext
        }
      )

      params.file_path = relativePath
      showSuccess(`Beleg gespeichert unter ${relativePath}`)
      receiptSaved = true
    } else if (filePathToSave) {
      // Fallback path: no in-memory buffer available for the dropped file
      // (e.g. no base64 was computed), so fall back to the native picker.
      const safeDesc = sanitizeFilePart(params.description || 'Beleg')
      const nextNumber = await window.api.transactions.getNextReceiptNumber(activeYear.value)
      const seq = String(nextNumber).padStart(3, '0')
      const baseName = `REC-${activeYear.value}-${seq}_${safeDesc}`

      const relativePath = await window.api.transactions.pickAndSaveReceipt(
        activeYear.value,
        baseName
      )
      if (relativePath) {
        params.file_path = relativePath
        showSuccess(`Beleg gespeichert unter ${relativePath}`)
        receiptSaved = true
      }
    }

    if (params.id) {
      const updated = await window.api.transactions.update(params.id, params)
      upsertLocal(updated)
    } else {
      const created = await window.api.transactions.create(params)
      upsertLocal(created)
    }

    isDialogOpen.value = false
    if (!receiptSaved) {
      showSuccess('Buchung gespeichert.')
    }
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Buchung konnte nicht gespeichert werden.')
  }
}

const selectedRow = ref<Record<string, unknown> | null>(null)
const isPanelOpen = ref(false)

const openDetail = (row: Record<string, unknown>) => {
  selectedRow.value = row
  if (!isWideDetail.value) {
    isPanelOpen.value = true
  }
}

watch(
  [tableData, isWideDetail],
  ([rows, wide]) => {
    if (rows.length === 0) {
      selectedRow.value = null
      isPanelOpen.value = false
      return
    }

    const selectedId = selectedRow.value?.id as number | undefined
    const freshRow = rows.find((row) => row.id === selectedId)
    selectedRow.value = freshRow ?? rows[0]

    if (wide) {
      isPanelOpen.value = false
    }
  },
  { immediate: true }
)

const handlePanelUpdated = (row: Record<string, unknown>) => {
  upsertLocal(row as unknown as Transaction)
}

const columns: Column[] = [{ key: 'item', label: 'Buchung' }]
const { isStatusSaving, updateRowStatus } = useTransactionStatusQuickEdit(upsertLocal)
</script>

<template>
  <div class="h-full w-full flex flex-col p-8 space-y-4">
    <PageHeader title="Alle Buchungen" :subtitle="`${activeYear}`">
      <template #actions>
        <Button variant="primary" @click="openCreatePage">
          <PhPlus :size="16" aria-hidden="true" />
          Buchung erfassen
        </Button>
      </template>
    </PageHeader>

    <SearchFilterBar
      v-model="filterSearch"
      placeholder="Suche"
      :has-active-filters="hasSecondaryFilters"
      :default-collapsed="true"
      @reset="resetSecondaryFilters"
    >
      <template #filters>
        <FilterSelect v-model="filterType" :active="!!filterType" aria-label="Nach Typ filtern">
          <option value="">Typ</option>
          <option value="income">Einnahmen</option>
          <option value="expense">Ausgaben</option>
          <option value="capital_expenditure">Investitionen</option>
          <option value="private">Privatbuchungen</option>
        </FilterSelect>

        <FilterSelect v-model="filterMonth" :active="!!filterMonth" aria-label="Nach Monat filtern">
          <option value="">Monat</option>
          <option v-for="m in monthOptions" :key="m.value" :value="m.value">{{ m.label }}</option>
        </FilterSelect>

        <FilterSelect
          v-model="filterCategory"
          :active="!!filterCategory"
          aria-label="Nach Kategorie filtern"
        >
          <option value="">Kategorie</option>
          <option v-for="cat in categories" :key="cat.name" :value="cat.name">
            {{ cat.name }}
          </option>
        </FilterSelect>

        <FilterSelect
          v-model="filterAccount"
          :active="!!filterAccount"
          aria-label="Nach Konto filtern"
        >
          <option value="">Konto</option>
          <option v-for="acc in accounts" :key="acc.name" :value="acc.name">{{ acc.name }}</option>
        </FilterSelect>

        <FilterSelect
          v-model="filterProject"
          :active="!!filterProject"
          aria-label="Nach Projekt filtern"
        >
          <option value="">Projekt</option>
          <option v-for="proj in projects" :key="proj.id" :value="proj.id">{{ proj.name }}</option>
        </FilterSelect>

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
      panel-title="Buchung"
      desktop-title="Buchungsdetails"
      :has-selection="!!selectedRow"
      empty-text="Wähle eine Buchung aus, um die Details zu sehen."
      @close-panel="isPanelOpen = false"
    >
      <template #desktop-head>
        {{ (selectedRow?.description as string) || 'Buchungsdetails' }}
      </template>

      <template #list>
        <div
          class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col min-h-0"
        >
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

          <EmptyState
            v-else-if="!loading && filteredTransactions.length === 0"
            :icon="PhReceipt"
            title="Keine Treffer"
            description="Für die gewählten Filter gibt es keine Buchungen."
          >
            <Button variant="secondary" @click="resetSecondaryFilters">
              Alle Filter zurücksetzen
            </Button>
          </EmptyState>

          <div v-else class="overflow-auto flex-1 flex flex-col">
            <DataTable
              :columns="columns"
              :data="tableData"
              :loading="loading"
              row-key="id"
              empty-text="Keine Buchungen vorhanden."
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
              <span class="text-text-muted text-xs"
                >{{ paidMetrics.paidCount }} Buchungen (bezahlt)</span
              >
              <span v-if="paidMetrics.income > 0" class="flex items-center gap-1.5 ml-auto">
                <span class="text-text-muted text-xs">Einnahmen</span>
                <span class="font-medium tabular-nums text-text-primary">{{
                  formatCurrency(paidMetrics.income)
                }}</span>
              </span>
              <span
                v-if="paidMetrics.expenses > 0"
                class="flex items-center gap-1.5"
                :class="paidMetrics.income === 0 ? 'ml-auto' : ''"
              >
                <span class="text-text-muted text-xs">Ausgaben</span>
                <span class="font-medium tabular-nums text-text-primary">{{
                  formatCurrency(paidMetrics.expenses)
                }}</span>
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
          @edit="openEditDialog"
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
          @close="isPanelOpen = false"
          @edit="openEditDialog"
          @deleted="removeLocal($event)"
          @updated="handlePanelUpdated"
        />
      </template>
    </ResponsiveListDetail>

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
  </div>
</template>

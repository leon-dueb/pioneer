<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Plus, FileText, Receipt, Filter, Search } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import type { Settings, Category, Project, Transaction } from '../../../shared/types'
import { formatCurrency, formatDate, formatTransactionType, transactionTypeColor } from '../lib/formatters'
import TransactionDialog from '../components/transactions/TransactionDialog.vue'
import DataTable from '../components/ui/DataTable.vue'
import Badge from '../components/ui/Badge.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Button from '../components/ui/button/Button.vue'
import Select from '../components/ui/Select.vue'
import type { Column } from '../components/ui/DataTable.vue'

const { transactions, loading, load } = useTransactions(activeYear)
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()
const route = useRoute()
const router = useRouter()

const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

const filterType = ref<string>('')
const filterCategory = ref<string>('')
const filterAccount = ref<string>('')
const filterProject = ref<string>('')
const filterSearch = ref<string>('')
const filterHasReceipt = ref<boolean>(false)

const isDialogOpen = ref(false)
const editingTransaction = ref<Partial<Transaction> | null>(null)

onMounted(async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  categories.value = await window.api.settings.getActiveCategories()
  projects.value = await window.api.settings.getActiveProjects()

  if (route.query.create === '1') {
    openCreateDialog()
    const nextQuery = { ...route.query }
    delete nextQuery.create
    delete nextQuery.mode
    await router.replace({ path: route.path, query: nextQuery })
  }
})

const filteredTransactions = computed(() => {
  return transactions.value.filter((t) => {
    if (filterType.value && t.type !== filterType.value) return false
    if (filterCategory.value && t.category_name !== filterCategory.value) return false
    if (filterAccount.value && t.account_name !== filterAccount.value) return false
    if (filterProject.value && t.project_id !== filterProject.value) return false
    if (filterHasReceipt.value && !t.file_path) return false
    if (filterSearch.value) {
      const search = filterSearch.value.toLowerCase()
      const desc = t.description?.toLowerCase() || ''
      const notes = t.notes?.toLowerCase() || ''
      if (!desc.includes(search) && !notes.includes(search)) return false
    }
    return true
  })
})

const tableData = computed(() =>
  filteredTransactions.value.map((t) => ({
    ...t,
    _projectName: projects.value.find((p) => p.id === t.project_id)?.name || null,
  } as Record<string, unknown>))
)

const hasActiveFilters = computed(
  () =>
    filterType.value ||
    filterCategory.value ||
    filterAccount.value ||
    filterProject.value ||
    filterSearch.value ||
    filterHasReceipt.value
)

const resetFilters = () => {
  filterType.value = ''
  filterCategory.value = ''
  filterAccount.value = ''
  filterProject.value = ''
  filterSearch.value = ''
  filterHasReceipt.value = false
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

const openCreateDialog = () => {
  editingTransaction.value = null
  isDialogOpen.value = true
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
    isDialogOpen.value = false
    load()
    showInfo('Buchung wurde geloescht.')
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
      throw new Error('Beleg konnte nicht gespeichert werden (keine gueltige Dateiquelle).')
    }

    params.file_path = relativePath
    showSuccess(`Beleg gespeichert unter ${relativePath}`)
  }

  if (params.id) {
    await window.api.transactions.update(params.id, params)
  } else {
    await window.api.transactions.create(params)
  }

  isDialogOpen.value = false
  load()
  if (!filePathToSave) {
    showSuccess('Buchung gespeichert.')
  }
}

const openReceipt = async (relativePath: string) => {
  try {
    await window.api.transactions.openReceipt(relativePath)
    showInfo(`Beleg in Finder geoeffnet: ${relativePath}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Beleg konnte nicht geoeffnet werden: ${message}`)
  }
}

const columns: Column[] = [
  { key: 'date', label: 'Datum' },
  { key: 'type', label: 'Typ' },
  { key: 'category', label: 'Kategorie / Projekt' },
  { key: 'account', label: 'Konto' },
  { key: 'description', label: 'Beschreibung' },
  { key: 'amount', label: 'Betrag', align: 'right' },
  { key: 'receipt', label: 'Beleg', align: 'center' },
]
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-7xl mx-auto space-y-6">
    <!-- Page Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text-primary">Einnahmen & Ausgaben</h1>
        <p class="text-sm text-text-secondary mt-1">Buchungen für das Jahr {{ activeYear }}</p>
      </div>
      <Button variant="primary" @click="openCreateDialog">
        <Plus class="w-4 h-4" aria-hidden="true" />
        E&A erfassen
      </Button>
    </div>

    <!-- Inline Filter Bar -->
    <div class="flex flex-wrap items-center gap-3">
      <!-- Search -->
      <div class="relative flex-1 min-w-[180px]">
        <Search
          class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
          aria-hidden="true"
        />
        <input
          v-model="filterSearch"
          type="text"
          placeholder="Suchen…"
          class="h-9 w-full rounded-md pl-9 pr-3 text-sm bg-[var(--input-bg)] text-text-primary border border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 placeholder:text-text-muted transition-colors duration-100"
        />
      </div>

      <Select v-model="filterType" class="w-36">
        <option value="">Alle Typen</option>
        <option value="income">Einnahme</option>
        <option value="expense">Ausgabe</option>
        <option value="capital_expenditure">Investition</option>
        <option value="private_einlage">Privateinlage</option>
        <option value="private_entnahme">Privatentnahme</option>
      </Select>

      <Select v-model="filterCategory" class="w-40">
        <option value="">Alle Kategorien</option>
        <option v-for="cat in categories" :key="cat.name" :value="cat.name">{{ cat.name }}</option>
      </Select>

      <Select v-model="filterAccount" class="w-36">
        <option value="">Alle Konten</option>
        <option v-for="acc in accounts" :key="acc.name" :value="acc.name">{{ acc.name }}</option>
      </Select>

      <Select v-model="filterProject" class="w-36">
        <option value="">Alle Projekte</option>
        <option v-for="proj in projects" :key="proj.id" :value="proj.id">{{ proj.name }}</option>
      </Select>

      <label
        class="flex items-center gap-2 cursor-pointer text-sm text-text-secondary hover:text-text-primary transition-colors duration-100 select-none"
      >
        <input
          type="checkbox"
          v-model="filterHasReceipt"
          class="rounded border-[var(--input-border)] text-accent focus:ring-accent"
        />
        Nur mit Beleg
      </label>

      <Button
        v-if="hasActiveFilters"
        variant="ghost"
        size="sm"
        @click="resetFilters"
        class="text-text-muted"
      >
        <Filter class="w-4 h-4" aria-hidden="true" />
        Zurücksetzen
      </Button>
    </div>

    <!-- Table -->
    <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col">
      <!-- Empty: no transactions at all -->
      <EmptyState
        v-if="!loading && transactions.length === 0"
        :icon="Receipt"
        title="Keine Buchungen vorhanden"
        :description="`Für das Jahr ${activeYear} wurden noch keine Einnahmen oder Ausgaben erfasst.`"
      >
        <Button variant="primary" @click="openCreateDialog">
          <Plus class="w-4 h-4" aria-hidden="true" />
          E&A erfassen
        </Button>
      </EmptyState>

      <!-- Empty: filters have no results -->
      <EmptyState
        v-else-if="!loading && filteredTransactions.length === 0"
        :icon="Filter"
        title="Keine Treffer"
        description="Es wurden keine Buchungen gefunden, die den gewählten Filtern entsprechen."
      >
        <Button variant="secondary" @click="resetFilters">Filter zurücksetzen</Button>
      </EmptyState>

      <!-- Table -->
      <div v-else class="overflow-auto flex-1">
        <DataTable
          :columns="columns"
          :data="tableData"
          :loading="loading"
          row-key="id"
          empty-text="Keine Buchungen vorhanden."
          @row-click="openEditDialog"
        >
          <template #cell-date="{ row }">
            <span class="text-sm text-text-secondary tabular-nums whitespace-nowrap">
              {{ formatDate(row.date as string) }}
            </span>
          </template>

          <template #cell-type="{ row }">
            <Badge :variant="transactionTypeColor[row.type as string]">
              {{ formatTransactionType(row.type as string) }}
            </Badge>
          </template>

          <template #cell-category="{ row }">
            <div class="flex flex-col gap-1">
              <span v-if="row.category_name" class="text-sm text-text-primary truncate max-w-[150px]">
                {{ row.category_name as string }}
              </span>
              <span v-else class="text-sm text-text-muted">—</span>
              <Badge v-if="row._projectName" variant="info">
                {{ row._projectName as string }}
              </Badge>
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

          <template #cell-amount="{ row }">
            <div class="flex flex-col items-end">
              <span
                class="text-sm font-medium tabular-nums"
                :class="
                  row.type === 'income'
                    ? 'text-success'
                    : row.type === 'expense'
                      ? 'text-danger'
                      : 'text-text-primary'
                "
              >
                <span v-if="row.type === 'income'" class="mr-0.5">+</span>
                <span v-else-if="row.type === 'expense'" class="mr-0.5">−</span>
                {{ formatCurrency(row.amount as number) }}
              </span>
              <span
                v-if="(row.business_use_percent as number) < 100"
                class="text-xs text-warning cursor-help mt-0.5"
                :title="getMissingAmountTooltip(row as unknown as Transaction)"
              >
                {{ row.business_use_percent as number }}% geschäftlich
              </span>
            </div>
          </template>

          <template #cell-receipt="{ row }">
            <button
              v-if="row.file_path"
              class="p-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="Beleg öffnen"
              @click.stop="openReceipt(row.file_path as string)"
              :aria-label="`Beleg öffnen: ${row.file_path as string}`"
            >
              <FileText class="w-4 h-4" aria-hidden="true" />
            </button>
            <span v-else class="text-text-muted">—</span>
          </template>
        </DataTable>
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
  </div>
</template>

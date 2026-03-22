<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  PhMagnifyingGlass,
  PhPlus,
  PhPaperclip,
  PhWallet,
  PhPencil,
  PhTrash,
  PhX,
} from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import { useFeedback } from '../composables/useFeedback'
import type { Category, Project, Settings } from '../../../shared/types'
import { formatCurrency, formatDate } from '../lib/formatters'
import DataTable from '../components/ui/DataTable.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Badge from '../components/ui/Badge.vue'
import Button from '../components/ui/button/Button.vue'
import IconButton from '../components/ui/IconButton.vue'
import Modal from '../components/ui/Modal.vue'
import PageHeader from '../components/PageHeader.vue'
import type { Column } from '../components/ui/DataTable.vue'

const router = useRouter()
const { showError, showInfo, showSuccess } = useFeedback()
const { transactions, loading, load: loadTransactions } = useTransactions(activeYear)

const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

const filterCategory = ref('')
const filterAccount = ref('')
const filterProject = ref('')
const filterSearch = ref('')
const filterHasReceipt = ref(false)

const isDeleteDialogOpen = ref(false)
const expenseToDelete = ref<number | null>(null)

onMounted(async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  categories.value = await window.api.settings.getActiveCategories()
  projects.value = await window.api.settings.getActiveProjects()
})

const expenses = computed(() => transactions.value.filter((entry) => entry.type === 'expense'))

const filteredExpenses = computed(() =>
  expenses.value.filter((entry) => {
    if (filterCategory.value && entry.category_name !== filterCategory.value) return false
    if (filterAccount.value && entry.account_name !== filterAccount.value) return false
    if (filterProject.value && entry.project_id !== filterProject.value) return false
    if (filterHasReceipt.value && !entry.file_path) return false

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
    _amountEffective: (entry.amount * entry.business_use_percent) / 100,
  } as Record<string, unknown>))
)

const hasFilters = computed(
  () =>
    !!filterCategory.value ||
    !!filterAccount.value ||
    !!filterProject.value ||
    !!filterSearch.value ||
    filterHasReceipt.value
)

const resetFilters = () => {
  filterCategory.value = ''
  filterAccount.value = ''
  filterProject.value = ''
  filterSearch.value = ''
  filterHasReceipt.value = false
}

const openCreateExpense = async () => {
  await router.push('/expenses/new')
}

const openEditExpense = async (row: Record<string, unknown>) => {
  await router.push(`/expenses/${row.id as number}/edit`)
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

const confirmDelete = (id: number) => {
  expenseToDelete.value = id
  isDeleteDialogOpen.value = true
}

const deleteExpense = async () => {
  if (!expenseToDelete.value) return
  try {
    await window.api.transactions.softDelete(expenseToDelete.value)
    isDeleteDialogOpen.value = false
    expenseToDelete.value = null
    showSuccess('Ausgabe wurde gelöscht.')
    await loadTransactions()
  } catch (error) {
    showError('Fehler beim Löschen: ' + (error instanceof Error ? error.message : String(error)))
  }
}

const columns: Column[] = [
  { key: 'date', label: 'Datum' },
  { key: 'description', label: 'Beschreibung' },
  { key: 'category', label: 'Kategorie / Projekt' },
  { key: 'amount', label: 'Betrag', align: 'right' },
  { key: 'receipt', label: 'Beleg', align: 'center' },
  { key: 'actions', label: '', align: 'right' },
]
</script>

<template>
  <div class="h-full flex flex-col p-6 pb-20 max-w-6xl mx-auto space-y-5">
    <PageHeader
      title="Ausgaben"
      :subtitle="`Betriebliche Kosten und Belege — ${activeYear}`"
    >
      <template #actions>
        <Button variant="primary" class="md:min-w-[220px]" @click="openCreateExpense">
          <PhPlus :size="16" aria-hidden="true" />
          Neue Ausgabe
        </Button>
      </template>
    </PageHeader>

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
        placeholder="Ausgaben suchen — Beschreibung oder Notizen…"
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
        v-if="hasFilters"
        @click="resetFilters"
        class="flex items-center gap-1 h-8 px-2.5 text-sm rounded-lg text-text-muted hover:text-text-primary transition-colors"
        aria-label="Filter zurücksetzen"
      >
        <PhX :size="13" aria-hidden="true" />
        Zurücksetzen
      </button>
    </div>

    <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col">
      <EmptyState
        v-if="!loading && expenses.length === 0"
        :icon="PhWallet"
        title="Keine Ausgaben vorhanden"
        :description="`Für ${activeYear} wurden noch keine Ausgaben erfasst.`"
      >
        <Button variant="primary" @click="openCreateExpense">
          <PhPlus :size="16" aria-hidden="true" />
          Erste Ausgabe erfassen
        </Button>
      </EmptyState>

      <EmptyState
        v-else-if="!loading && filteredExpenses.length === 0"
        :icon="PhMagnifyingGlass"
        title="Keine Treffer"
        description="Die Filter liefern aktuell keine Ausgaben."
      >
        <Button variant="secondary" @click="resetFilters">Filter zurücksetzen</Button>
      </EmptyState>

      <div v-else class="overflow-auto flex-1">
        <DataTable
          :columns="columns"
          :data="tableData"
          :loading="loading"
          row-key="id"
          empty-text="Keine Ausgaben vorhanden."
        >
          <template #cell-date="{ row }">
            <span class="text-sm text-text-secondary tabular-nums whitespace-nowrap">
              {{ formatDate(row.date as string) }}
            </span>
          </template>

          <template #cell-description="{ row }">
            <div class="flex flex-col">
              <span class="text-sm text-text-primary font-medium truncate max-w-[260px]">
                {{ (row.description as string) || 'Ohne Beschreibung' }}
              </span>
              <span v-if="row.notes" class="text-xs text-text-muted truncate max-w-[260px]">
                {{ row.notes as string }}
              </span>
            </div>
          </template>

          <template #cell-category="{ row }">
            <div class="flex flex-wrap items-center gap-1">
              <Badge v-if="row.category_name" variant="neutral">{{ row.category_name as string }}</Badge>
              <Badge v-if="row._projectName" variant="info">{{ row._projectName as string }}</Badge>
              <span v-if="!row.category_name && !row._projectName" class="text-sm text-text-muted">—</span>
            </div>
          </template>

          <template #cell-amount="{ row }">
            <div class="flex flex-col items-end">
              <span class="text-sm font-medium tabular-nums text-danger">
                − {{ formatCurrency(row.amount as number) }}
              </span>
              <span
                v-if="(row.business_use_percent as number) < 100"
                class="text-xs text-text-muted tabular-nums"
              >
                Effektiv: {{ formatCurrency(row._amountEffective as number) }}
              </span>
            </div>
          </template>

          <template #cell-receipt="{ row }">
            <IconButton
              v-if="row.file_path"
              :icon="PhPaperclip"
              label="Beleg öffnen"
              @click.stop="openReceipt(row.file_path as string)"
            />
            <span v-else class="text-text-muted">—</span>
          </template>

          <template #cell-actions="{ row }">
            <div class="flex items-center gap-1 justify-end">
              <IconButton
                :icon="PhPencil"
                label="Bearbeiten"
                @click.stop="openEditExpense(row)"
              />
              <IconButton
                :icon="PhTrash"
                label="Löschen"
                variant="danger"
                @click.stop="confirmDelete(row.id as number)"
              />
            </div>
          </template>
        </DataTable>
      </div>
    </div>

    <!-- Delete Confirmation Dialog -->
    <Modal
      :open="isDeleteDialogOpen"
      title="Ausgabe löschen?"
      size="sm"
      @close="isDeleteDialogOpen = false"
    >
      <template #body>
        <p class="text-sm text-text-secondary leading-relaxed">
          Möchtest du diese Ausgabe wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.
        </p>
      </template>
      <template #footer>
        <Button variant="ghost" @click="isDeleteDialogOpen = false">Abbrechen</Button>
        <Button variant="danger" @click="deleteExpense">Löschen</Button>
      </template>
    </Modal>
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

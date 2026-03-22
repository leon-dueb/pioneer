<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { FileText, Plus, Search, Wallet } from 'lucide-vue-next'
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
import Select from '../components/ui/Select.vue'
import type { Column } from '../components/ui/DataTable.vue'

const router = useRouter()
const { showError, showInfo } = useFeedback()
const { transactions, loading } = useTransactions(activeYear)

const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

const filterCategory = ref('')
const filterAccount = ref('')
const filterProject = ref('')
const filterSearch = ref('')
const filterHasReceipt = ref(false)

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

const columns: Column[] = [
  { key: 'date', label: 'Datum' },
  { key: 'description', label: 'Beschreibung' },
  { key: 'category', label: 'Kategorie / Projekt' },
  { key: 'amount', label: 'Betrag', align: 'right' },
  { key: 'receipt', label: 'Beleg', align: 'center' },
]
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-6xl mx-auto space-y-6">
    <div class="rounded-xl border border-border-subtle bg-bg-surface p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div>
        <p class="text-xs uppercase tracking-[0.14em] text-text-muted">Primärbereich</p>
        <h1 class="mt-1 text-2xl font-semibold text-text-primary">Ausgaben</h1>
        <p class="text-sm text-text-secondary mt-2">
          Erfassung und Kontrolle aller Ausgaben für {{ activeYear }}.
        </p>
      </div>
      <Button variant="primary" class="md:min-w-[220px]" @click="openCreateExpense">
        <Plus class="w-4 h-4" aria-hidden="true" />
        Neue Ausgabe
      </Button>
    </div>

    <div class="rounded-lg border border-border-subtle bg-bg-surface p-3 flex flex-wrap items-center gap-3">
      <div class="relative flex-1 min-w-[220px]">
        <Search
          class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
          aria-hidden="true"
        />
        <input
          v-model="filterSearch"
          type="text"
          placeholder="Ausgaben suchen…"
          class="h-9 w-full rounded-md pl-9 pr-3 text-sm bg-[var(--input-bg)] text-text-primary border border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 placeholder:text-text-muted"
        />
      </div>

      <Select v-model="filterCategory" class="w-40">
        <option value="">Alle Kategorien</option>
        <option v-for="cat in categories" :key="cat.name" :value="cat.name">{{ cat.name }}</option>
      </Select>

      <Select v-model="filterAccount" class="w-40">
        <option value="">Alle Konten</option>
        <option v-for="acc in accounts" :key="acc.name" :value="acc.name">{{ acc.name }}</option>
      </Select>

      <Select v-model="filterProject" class="w-40">
        <option value="">Alle Projekte</option>
        <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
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

      <Button v-if="hasFilters" variant="ghost" size="sm" @click="resetFilters">Zurücksetzen</Button>
    </div>

    <div class="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex-1 flex flex-col">
      <EmptyState
        v-if="!loading && expenses.length === 0"
        :icon="Wallet"
        title="Keine Ausgaben vorhanden"
        :description="`Für ${activeYear} wurden noch keine Ausgaben erfasst.`"
      >
        <Button variant="primary" @click="openCreateExpense">
          <Plus class="w-4 h-4" aria-hidden="true" />
          Erste Ausgabe erfassen
        </Button>
      </EmptyState>

      <EmptyState
        v-else-if="!loading && filteredExpenses.length === 0"
        :icon="Search"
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
          @row-click="openEditExpense"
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
            <div class="flex flex-col gap-1">
              <span class="text-sm text-text-primary">{{ (row.category_name as string) || '—' }}</span>
              <Badge v-if="row._projectName" variant="info">{{ row._projectName as string }}</Badge>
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
  </div>
</template>

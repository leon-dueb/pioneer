<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  PhArrowRight,
  PhClockCounterClockwise,
  PhDownloadSimple,
  PhMagnifyingGlass,
  PhPencil,
  PhPlus,
  PhTrash,
  PhX
} from '@phosphor-icons/vue'
import { useRouter } from 'vue-router'
import type { Project } from '../../../shared/types'
import { activeYear } from '../composables/useAppState'
import { useDialog } from '../composables/useDialog'
import { useFeedback } from '../composables/useFeedback'
import { useTimeTracking } from '../composables/useTimeTracking'
import { formatDate, formatHours } from '../lib/formatters'
import Button from '../components/ui/Button.vue'
import DataTable from '../components/ui/DataTable.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import FilterSelect from '../components/ui/FilterSelect.vue'
import PageShell from '../components/ui/PageShell.vue'
import type { Column } from '../components/ui/DataTable.vue'
import { refreshTrashCount } from '../composables/useTrashCount'

const router = useRouter()
const dialog = useDialog()
const { showError, showInfo, showSuccess } = useFeedback()
const { entries, loading, error: loadError, load } = useTimeTracking(activeYear)

const projects = ref<Project[]>([])
const selectedIds = ref<number[]>([])
const deletingId = ref<number | null>(null)

const filterProject = ref('')
const filterSearch = ref('')
const filterFrom = ref('')
const filterTo = ref('')
const onlyUnbilled = ref(false)

const projectMap = computed(() => {
  const map = new Map<string, Project>()
  for (const project of projects.value) map.set(project.id, project)
  return map
})

const filteredEntries = computed(() => {
  return entries.value.filter((entry) => {
    if (filterProject.value && entry.project_id !== filterProject.value) return false
    if (onlyUnbilled.value && entry.billed_invoice_id != null) return false
    if (filterFrom.value && entry.date < filterFrom.value) return false
    if (filterTo.value && entry.date > filterTo.value) return false

    if (filterSearch.value.trim()) {
      const query = filterSearch.value.toLowerCase()
      const note = (entry.note || '').toLowerCase()
      const projectName = entry.project_id
        ? (projectMap.value.get(entry.project_id)?.name || '').toLowerCase()
        : ''
      if (!note.includes(query) && !projectName.includes(query)) return false
    }

    return true
  })
})

const selectedMinutes = computed(() =>
  filteredEntries.value
    .filter((entry) => selectedIds.value.includes(entry.id))
    .reduce((sum, entry) => sum + entry.minutes, 0)
)

const listStats = computed(() => {
  const total = filteredEntries.value.length
  const unbilled = filteredEntries.value.filter((entry) => !entry.billed_invoice_id).length
  return { total, unbilled }
})

const isSelected = (id: number): boolean => selectedIds.value.includes(id)

const toggleSelected = (id: number): void => {
  selectedIds.value = isSelected(id)
    ? selectedIds.value.filter((current) => current !== id)
    : [...selectedIds.value, id]
}

const resetFilters = (): void => {
  filterProject.value = ''
  filterSearch.value = ''
  filterFrom.value = ''
  filterTo.value = ''
  onlyUnbilled.value = false
}

const openCreatePage = async (): Promise<void> => {
  await router.push('/time-tracking/new')
}

const openEditPage = async (id: number): Promise<void> => {
  await router.push(`/time-tracking/${id}/edit`)
}

const exportCsv = async (): Promise<void> => {
  try {
    const result = await window.api.exports.timeTrackingCsv(activeYear.value)
    showSuccess(`CSV exportiert: ${result.file_path}`)
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  }
}

const deleteEntry = async (id: number): Promise<void> => {
  const ok = await dialog.confirm({
    title: 'Zeiteintrag löschen',
    message: 'Diesen Zeiteintrag wirklich löschen?',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!ok) return

  deletingId.value = id
  try {
    await window.api.timeTracking.softDelete(id)
    void refreshTrashCount()
    selectedIds.value = selectedIds.value.filter((entryId) => entryId !== id)
    showInfo('Zeiteintrag gelöscht.')
    await load()
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  } finally {
    deletingId.value = null
  }
}

const convertSelectedToInvoice = async (): Promise<void> => {
  if (selectedIds.value.length === 0) {
    showInfo('Bitte zuerst Zeiteinträge auswählen.')
    return
  }

  try {
    const draft = await window.api.timeTracking.buildInvoiceDraft(selectedIds.value)
    const draftKey = `time-draft-${Date.now()}`

    sessionStorage.setItem(
      draftKey,
      JSON.stringify({
        sourceEntryIds: draft.sourceEntryIds,
        project_id: draft.project_id,
        items: draft.items
      })
    )

    await router.push({
      path: '/invoices/new',
      query: { timeDraft: draftKey }
    })
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  }
}

const columns: Column[] = [
  { key: 'date', label: 'Datum' },
  { key: 'project', label: 'Projekt' },
  { key: 'minutes', label: 'Minuten', align: 'right' },
  { key: 'hours', label: 'Stunden', align: 'right' },
  { key: 'note', label: 'Notiz' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: '', align: 'right' }
]

const tableData = computed(() =>
  filteredEntries.value.map(
    (entry) =>
      ({
        ...entry,
        _projectName: entry.project_id
          ? projectMap.value.get(entry.project_id)?.name || 'Unbekannt'
          : '—'
      }) as Record<string, unknown>
  )
)

onMounted(async () => {
  try {
    // All projects, so entries on an archived project still show its name.
    projects.value = await window.api.settings.getProjects()
  } catch (error) {
    showError(
      `Stammdaten konnten nicht geladen werden: ${error instanceof Error ? error.message : String(error)}`
    )
  }
})
</script>

<template>
  <PageShell title="Zeiterfassung" :subtitle="`${activeYear}`">
    <template #actions>
      <Button variant="signal" class="md:min-w-[220px]" @click="openCreatePage">
        <PhPlus :size="16" />
        Neuer Eintrag
      </Button>
    </template>

    <div class="flex h-full min-h-0 flex-col space-y-6">
      <div class="rounded-md border border-line bg-surface px-4 py-3 flex items-start gap-3">
        <PhClockCounterClockwise :size="18" class="text-signal-text mt-0.5" />
        <div>
          <p class="text-small text-ink font-medium">Arbeitszeiten pro Projekt erfassen</p>
          <p class="text-label text-ink-3 mt-1">
            Hier siehst du alle bisherigen Zeiteinträge. Mit „Neuer Eintrag“ öffnest du die
            Erfassung in einer eigenen Ansicht.
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div class="stat-card">
          <div class="stat-label">Einträge im Filter</div>
          <div class="stat-value">{{ listStats.total }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Noch offen</div>
          <div class="stat-value">{{ listStats.unbilled }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Ausgewählt</div>
          <div class="stat-value">{{ selectedIds.length }} ({{ selectedMinutes }} min)</div>
        </div>
      </div>

      <div class="space-y-2">
        <div class="relative">
          <PhMagnifyingGlass
            :size="15"
            class="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none"
          />
          <input
            v-model="filterSearch"
            type="text"
            placeholder="Zeiteinträge suchen — Projekt oder Notiz…"
            class="h-9 w-full rounded-md pl-9 pr-9 text-small bg-surface border border-line focus:border-signal-text focus:outline-none focus:ring-1 focus:ring-focus-ring placeholder:text-ink-3 transition-colors text-ink"
          />
          <button
            v-if="filterSearch"
            @click="filterSearch = ''"
            class="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink transition-colors"
            aria-label="Suche löschen"
          >
            <PhX :size="14" />
          </button>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <FilterSelect
            v-model="filterProject"
            :active="!!filterProject"
            aria-label="Nach Projekt filtern"
          >
            <option value="">Projekt</option>
            <option
              v-for="project in projects.filter((p) => !p.is_archived)"
              :key="project.id"
              :value="project.id"
            >
              {{ project.name }}
            </option>
          </FilterSelect>

          <input v-model="filterFrom" type="date" class="filter-control" aria-label="Von Datum" />
          <input v-model="filterTo" type="date" class="filter-control" aria-label="Bis Datum" />

          <button
            @click="onlyUnbilled = !onlyUnbilled"
            class="filter-toggle"
            :class="onlyUnbilled ? 'filter-toggle--active' : ''"
          >
            Nur offen
          </button>

          <button
            v-if="filterProject || filterFrom || filterTo || onlyUnbilled || filterSearch"
            @click="resetFilters"
            class="flex items-center gap-1 h-8 px-2.5 text-small rounded-md text-ink-3 hover:text-ink transition-colors"
          >
            <PhX :size="13" />
            Zurücksetzen
          </button>
        </div>
      </div>

      <div
        class="bg-surface border border-line-subtle rounded-md overflow-hidden flex-1 flex flex-col min-h-0"
      >
        <div
          v-if="loadError"
          class="flex-1 flex flex-col items-center justify-center gap-3 py-16 px-6 text-center"
        >
          <div
            class="max-w-md w-full rounded-md border border-negative/40 bg-negative-wash p-5 text-left"
          >
            <h2 class="text-small font-semibold text-negative mb-1">
              Zeiteinträge konnten nicht geladen werden
            </h2>
            <p class="text-label text-negative/70 mb-4 break-all">{{ loadError }}</p>
            <Button size="sm" @click="load">Erneut laden</Button>
          </div>
        </div>

        <EmptyState
          v-else-if="!loading && entries.length === 0"
          :icon="PhClockCounterClockwise"
          title="Keine Zeiteinträge vorhanden"
          :description="`Für ${activeYear} wurden noch keine Zeiteinträge erfasst.`"
        >
          <Button @click="openCreatePage">
            <PhPlus :size="16" />
            Ersten Eintrag erstellen
          </Button>
        </EmptyState>

        <EmptyState
          v-else-if="!loading && filteredEntries.length === 0"
          :icon="PhMagnifyingGlass"
          title="Keine Treffer"
          description="Die Filter liefern aktuell keine Zeiteinträge."
        >
          <Button @click="resetFilters">Filter zurücksetzen</Button>
        </EmptyState>

        <div v-else class="overflow-auto flex-1 flex flex-col">
          <DataTable
            :columns="columns"
            :data="tableData"
            :loading="loading"
            row-key="id"
            empty-text="Keine Zeiteinträge vorhanden."
          >
            <template #cell-date="{ row }">
              <div class="flex items-center gap-2">
                <input
                  type="checkbox"
                  :checked="isSelected(row.id as number)"
                  :disabled="(row.billed_invoice_id as number | null) != null"
                  @change="toggleSelected(row.id as number)"
                />
                <span class="text-small text-ink-2 tabular-nums">{{
                  formatDate(row.date as string)
                }}</span>
              </div>
            </template>

            <template #cell-project="{ row }">
              <span class="text-small text-ink">{{ row._projectName as string }}</span>
            </template>

            <template #cell-minutes="{ row }">
              <span class="text-small text-ink tabular-nums">{{ row.minutes as number }}</span>
            </template>

            <template #cell-hours="{ row }">
              <span class="text-small text-ink-2 tabular-nums">{{
                formatHours(row.minutes as number)
              }}</span>
            </template>

            <template #cell-note="{ row }">
              <span class="text-small text-ink-3 truncate max-w-[260px]">{{
                (row.note as string) || '—'
              }}</span>
            </template>

            <template #cell-status="{ row }">
              <span v-if="row.billed_invoice_id" class="text-label text-positive"
                >Verrechnet (#{{ row.billed_invoice_id as number }})</span
              >
              <span v-else class="text-label text-caution">Offen</span>
            </template>

            <template #cell-actions="{ row }">
              <div class="inline-flex items-center gap-1">
                <Button variant="ghost" size="sm" @click="openEditPage(row.id as number)">
                  <PhPencil :size="14" class="mr-1" />
                  Bearbeiten
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  class="text-negative"
                  :loading="deletingId === (row.id as number)"
                  @click="deleteEntry(row.id as number)"
                >
                  <PhTrash :size="14" />
                </Button>
              </div>
            </template>
          </DataTable>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-end gap-2">
        <Button @click="exportCsv">
          <PhDownloadSimple :size="15" class="mr-1" />
          CSV Export
        </Button>
        <Button
          variant="signal"
          :disabled="selectedIds.length === 0"
          @click="convertSelectedToInvoice"
        >
          <PhArrowRight :size="15" class="mr-1" />
          In Rechnung übernehmen
        </Button>
      </div>
    </div>
  </PageShell>
</template>

<style scoped>
.stat-card {
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg-surface);
  padding: 10px 12px;
}

.stat-label {
  font-size: 12px;
  color: var(--ink-2);
}

.stat-value {
  margin-top: 2px;
  font-size: 16px;
  color: var(--ink);
  font-weight: 700;
}

/* .filter-control / .filter-toggle come from the shared @layer components block
   in assets/main.css. Local copies previously lived here and — being unlayered
   scoped styles — silently overrode the shared ones, which is why this view's
   filter row diverged (no chevron, no hover state) from every other list view. */
</style>

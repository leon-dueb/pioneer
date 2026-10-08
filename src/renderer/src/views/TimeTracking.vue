<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { PhDownloadSimple, PhPlus } from '@phosphor-icons/vue'
import type { Project, TimeEntry } from '../../../shared/types'
import Button from '../components/ui/Button.vue'
import Checkbox from '../components/ui/Checkbox.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import HourglassDrawing from '../components/ui/drawings/HourglassDrawing.vue'
import LedgerLayout from '../components/ui/LedgerLayout.vue'
import LedgerTable, { type LedgerColumn } from '../components/ui/LedgerTable.vue'
import ListToolbar from '../components/ui/ListToolbar.vue'
import NoResults from '../components/ui/NoResults.vue'
import PageShell from '../components/ui/PageShell.vue'
import Select from '../components/ui/Select.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import TimeEntrySheet from '../components/time-tracking/TimeEntrySheet.vue'
import { activeYear } from '../composables/useAppState'
import { useListState } from '../composables/useListState'
import { useSoftDelete } from '../composables/useSoftDelete'
import { useTimeTracking } from '../composables/useTimeTracking'
import { useToast } from '../composables/useToast'
import { todayIso } from '../lib/dates'
import { formatAmount, formatDate } from '../lib/formatters'
import { statusOptions } from '../lib/list-state'
import { errorMessage } from '../lib/error-message'

interface TimeRow extends TimeEntry {
  projectName: string
  /** The invoice number of a billed entry, e.g. "INV-2026-004". */
  invoiceNumber: string | null
}

const STATUS_LABELS = { open: 'Offen', billed: 'Verrechnet' }

const router = useRouter()
const toast = useToast()
const { softDelete } = useSoftDelete()
const { entries, loading, error: loadError, load } = useTimeTracking(activeYear)

const projects = ref<Project[]>([])
const invoiceNumbers = ref(new Map<number, string>())
const selectedKey = ref<string | number | null>(null)
const checked = ref(new Set<number>())
const sheetOpen = ref(false)
const editing = ref<TimeEntry | null>(null)
const converting = ref(false)

const projectNames = computed(
  () => new Map(projects.value.map((project) => [project.id, project.name]))
)

const list = useListState(
  'time-entries',
  { sort: { key: 'date', dir: 'desc' }, filters: { project: null } },
  () => ({
    status: STATUS_LABELS,
    filters: {
      project: { name: 'Projekt', value: (id) => projectNames.value.get(String(id)) ?? '–' }
    }
  })
)

onMounted(async () => {
  try {
    // All projects, so entries on an archived project still show its name.
    projects.value = await window.api.settings.getProjects()
  } catch (error) {
    toast.error(`Projekte konnten nicht geladen werden: ${errorMessage(error)}`)
  }
})

// Billed entries link to their invoice by number. Most invoices are in the same year; an entry
// from late December can be billed in January, so the rest are looked up one by one.
async function loadInvoiceNumbers(): Promise<void> {
  const ids = new Set(entries.value.flatMap((entry) => entry.billed_invoice_id ?? []))
  if (ids.size === 0) return
  try {
    const numbers = new Map<number, string>()
    for (const invoice of await window.api.invoices.list(activeYear.value)) {
      if (ids.has(invoice.id)) numbers.set(invoice.id, invoice.number)
    }
    for (const id of ids) {
      if (numbers.has(id)) continue
      const invoice = await window.api.invoices.get(id)
      if (invoice) numbers.set(id, invoice.number)
    }
    invoiceNumbers.value = numbers
  } catch {
    // The status still says "Verrechnet"; only the number is missing.
  }
}

watch(entries, () => {
  void loadInvoiceNumbers()
  // Keep only ticks on entries that are still there and still open.
  const open = new Set(entries.value.filter((e) => e.billed_invoice_id == null).map((e) => e.id))
  checked.value = new Set([...checked.value].filter((id) => open.has(id)))
})

const rows = computed<TimeRow[]>(() =>
  entries.value.map((entry) => ({
    ...entry,
    projectName: (entry.project_id && projectNames.value.get(entry.project_id)) || '–',
    invoiceNumber:
      entry.billed_invoice_id != null
        ? (invoiceNumbers.value.get(entry.billed_invoice_id) ?? null)
        : null
  }))
)

const result = list.apply(rows, {
  search: ['note', 'projectName', 'invoiceNumber'],
  date: (row) => row.date,
  status: (row) => (row.billed_invoice_id != null ? 'billed' : 'open'),
  filters: { project: (row, value) => row.project_id === value },
  sort: {
    date: (row) => row.date,
    project: (row) => row.projectName,
    note: (row) => row.note,
    minutes: (row) => row.minutes
  }
})

const columns: LedgerColumn<TimeRow>[] = [
  { key: 'select', label: 'Auswahl', width: '2.75rem' },
  { key: 'date', label: 'Datum', kind: 'date', width: '7rem', sortable: true },
  { key: 'project', label: 'Projekt', width: '11rem', sortable: true, value: (r) => r.projectName },
  { key: 'note', label: 'Beschreibung', sortable: true },
  { key: 'minutes', label: 'Dauer', unit: 'h', kind: 'amount', width: '6rem', sortable: true },
  { key: 'status', label: 'Status', width: '15rem' }
]

const hours = (minutes: number): string => formatAmount(minutes / 60)
const sumMinutes = (list: TimeEntry[]): number =>
  list.reduce((sum, entry) => sum + entry.minutes, 0)

const projectFilterOptions = computed(() => [
  { value: null, label: 'Alle Projekte' },
  ...projects.value
    .filter((project) => !project.is_archived || project.id === list.state.filters.project)
    .map((project) => ({ value: project.id, label: project.name }))
])

// ─── Selection for billing ───────────────────────────────────────

const selectable = computed(() =>
  result.value.visible.filter((row) => row.billed_invoice_id == null)
)
const selection = computed(() => selectable.value.filter((row) => checked.value.has(row.id)))
const allChecked = computed(
  () => selectable.value.length > 0 && selection.value.length === selectable.value.length
)
const selectionProjects = computed(() => new Set(selection.value.map((row) => row.project_id)))

function setChecked(id: number, value: boolean): void {
  const next = new Set(checked.value)
  if (value) next.add(id)
  else next.delete(id)
  checked.value = next
}

function setAllChecked(value: boolean): void {
  checked.value = value ? new Set(selectable.value.map((row) => row.id)) : new Set()
}

async function createInvoice(): Promise<void> {
  if (converting.value || selection.value.length === 0) return
  converting.value = true
  try {
    const draft = await window.api.timeTracking.buildInvoiceDraft(
      selection.value.map((row) => row.id)
    )
    // The invoice editor reads the draft from sessionStorage and removes it.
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
      query: { timeDraft: draftKey, source: 'time-tracking' }
    })
  } catch (error) {
    toast.error(`Rechnung konnte nicht vorbereitet werden: ${errorMessage(error)}`)
  } finally {
    converting.value = false
  }
}

// ─── Sheet, delete, export ───────────────────────────────────────

const defaultDate = computed(() =>
  activeYear.value === new Date().getFullYear() ? todayIso() : `${activeYear.value}-01-01`
)

// The filtered project, else the one worked on last, else the first active project.
const defaultProjectId = computed(() => {
  const filtered = list.state.filters.project
  if (typeof filtered === 'string') return filtered
  const active = projects.value.filter((project) => !project.is_archived)
  const recent = entries.value.find((entry) =>
    active.some((project) => project.id === entry.project_id)
  )
  return recent?.project_id ?? active[0]?.id ?? null
})

const editingInvoiceNumber = computed(() => {
  const id = editing.value?.billed_invoice_id
  return id != null ? (invoiceNumbers.value.get(id) ?? null) : null
})

function openCreate(): void {
  editing.value = null
  sheetOpen.value = true
}

function openEdit(entry: TimeEntry): void {
  editing.value = entry
  sheetOpen.value = true
}

async function onSaved(entry: TimeEntry): Promise<void> {
  await load()
  selectedKey.value = entry.id
  if (!entry.date.startsWith(String(activeYear.value))) {
    toast.info(`Der Eintrag liegt in ${entry.date.slice(0, 4)}. Wechsle das Jahr, um ihn zu sehen.`)
  }
}

async function remove(entry: TimeEntry): Promise<void> {
  const visible = result.value.visible
  const index = visible.findIndex((row) => row.id === entry.id)
  const next = index === -1 ? null : (visible[index + 1] ?? visible[index - 1])?.id
  await softDelete({
    run: () => window.api.timeTracking.softDelete(entry.id),
    key: entry.id,
    label: 'Zeiteintrag',
    onDone: () => {
      entries.value = entries.value.filter((row) => row.id !== entry.id)
      if (selectedKey.value === entry.id) selectedKey.value = next ?? null
    },
    onRestored: load
  })
}

async function exportCsv(): Promise<void> {
  try {
    const exported = await window.api.exports.timeTrackingCsv(activeYear.value)
    toast.success(`CSV gespeichert: ${exported.file_path}`)
  } catch (error) {
    toast.error(`CSV konnte nicht exportiert werden: ${errorMessage(error)}`)
  }
}
</script>

<template>
  <PageShell title="Zeiterfassung" fill>
    <template #actions>
      <Button :icon="PhDownloadSimple" @click="exportCsv">CSV exportieren</Button>
      <!-- While entries are ticked, "Rechnung erstellen" is the page's one signal button. -->
      <Button
        :variant="selection.length > 0 ? 'default' : 'signal'"
        :icon="PhPlus"
        @click="openCreate"
      >
        Zeit erfassen
      </Button>
    </template>

    <LedgerLayout>
      <template #toolbar>
        <ListToolbar
          v-model:search="list.state.search"
          v-model:status="list.state.status"
          v-model:period="list.state.period"
          :status-options="statusOptions(STATUS_LABELS, result.counts)"
          :chips="list.activeChips"
          :shown="result.visible.length"
          :total="result.total"
          search-placeholder="Projekt, Beschreibung oder Rechnung"
          @clear="list.reset()"
        >
          <template #filters>
            <div class="w-48">
              <Select
                :model-value="list.state.filters.project"
                :options="projectFilterOptions"
                aria-label="Projekt"
                @update:model-value="list.setFilter('project', $event)"
              />
            </div>
          </template>
        </ListToolbar>
      </template>

      <LedgerTable
        v-model:sort="list.state.sort"
        v-model:selected-key="selectedKey"
        :columns="columns"
        :rows="result.visible"
        row-key="id"
        label="Zeiteinträge"
        :loading="loading"
        :group-by="list.state.sort.key === 'date' ? (row) => row.date : undefined"
        :group-total="sumMinutes"
        :format-total="hours"
        :total="
          result.visible.length > 0
            ? { label: 'Total', cents: sumMinutes(result.visible) }
            : undefined
        "
        @open="openEdit"
        @delete="remove"
      >
        <template #head-select>
          <Checkbox
            :model-value="allChecked"
            :disabled="selectable.length === 0"
            @update:model-value="setAllChecked"
          >
            <span class="sr-only">Alle offenen Einträge auswählen</span>
          </Checkbox>
        </template>
        <template #cell-select="{ row }">
          <!-- Ticking must not also select or open the row. -->
          <span v-if="row.billed_invoice_id == null" class="flex" @click.stop @dblclick.stop>
            <Checkbox
              :model-value="checked.has(row.id)"
              @update:model-value="setChecked(row.id, $event)"
            >
              <span class="sr-only">Eintrag vom {{ formatDate(row.date) }} auswählen</span>
            </Checkbox>
          </span>
        </template>
        <template #cell-note="{ row }">
          <span :class="!row.note && 'text-ink-3'">{{ row.note || '–' }}</span>
        </template>
        <template #cell-minutes="{ row }">{{ hours(row.minutes) }}</template>
        <template #cell-status="{ row }">
          <span v-if="row.billed_invoice_id != null" class="flex items-center gap-2">
            <StatusPill variant="positive">Verrechnet</StatusPill>
            <RouterLink
              v-if="row.invoiceNumber"
              :to="{ path: '/invoices', query: { select: `invoice-${row.billed_invoice_id}` } }"
              class="truncate rounded-xs font-mono text-label text-ink-2 underline decoration-line-control underline-offset-2 transition-colors duration-hover ease-out hover:text-ink hover:decoration-ink"
              @click.stop
            >
              {{ row.invoiceNumber }}
            </RouterLink>
          </span>
          <StatusPill v-else>Offen</StatusPill>
        </template>
        <template #empty>
          <EmptyState
            v-if="loadError"
            title="Zeiteinträge konnten nicht geladen werden"
            :description="loadError"
          >
            <Button @click="load">Erneut laden</Button>
          </EmptyState>
          <EmptyState
            v-else-if="entries.length === 0"
            title="Noch keine Zeit erfasst"
            :description="`Hier sammeln sich deine Stunden aus ${activeYear}, bis du sie in einem Zug verrechnest.`"
          >
            <template #drawing><HourglassDrawing /></template>
          </EmptyState>
          <NoResults v-else @clear="list.reset()" />
        </template>
      </LedgerTable>

      <div
        v-if="selection.length > 0"
        class="flex shrink-0 flex-wrap items-center gap-3 border-t border-line px-4 py-2"
      >
        <p class="text-small text-ink tabular" aria-live="polite">
          <span class="font-medium">{{ selection.length }}</span>
          {{ selection.length === 1 ? 'Eintrag' : 'Einträge' }} ·
          <span class="font-medium">{{ hours(sumMinutes(selection)) }}</span> h
        </p>
        <p v-if="selectionProjects.size > 1" class="text-small text-caution">
          Eine Rechnung fasst Einträge aus einem Projekt zusammen. Wähle nur eines.
        </p>
        <div class="ml-auto flex items-center gap-2">
          <Button variant="ghost" @click="setAllChecked(false)">Auswahl aufheben</Button>
          <Button
            variant="signal"
            :loading="converting"
            :disabled="selectionProjects.size > 1"
            @click="createInvoice"
          >
            Rechnung erstellen
          </Button>
        </div>
      </div>
    </LedgerLayout>

    <TimeEntrySheet
      v-model:open="sheetOpen"
      :entry="editing"
      :projects="projects"
      :default-date="defaultDate"
      :default-project-id="defaultProjectId"
      :invoice-number="editingInvoiceNumber"
      @saved="onSaved"
      @delete="remove"
    />
  </PageShell>
</template>

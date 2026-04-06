<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { PhPlus, PhMagnifyingGlass, PhFolderOpen, PhPencil, PhTrash } from '@phosphor-icons/vue'
import Button from '../components/ui/button/Button.vue'
import IconButton from '../components/ui/IconButton.vue'
import Input from '../components/ui/input/Input.vue'
import InputField from '../components/ui/InputField.vue'
import Modal from '../components/ui/Modal.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import PageHeader from '../components/PageHeader.vue'
import { useFeedback } from '../composables/useFeedback'
import type { Project } from '../../../shared/types'

const projects = ref<Project[]>([])
const searchQuery = ref('')
const isDialogOpen = ref(false)
const isDeleteDialogOpen = ref(false)
const projectToDelete = ref<string | null>(null)
const isSaving = ref(false)
const isLoading = ref(false)
const { showError, showSuccess } = useFeedback()

const form = ref({
  name: '',
  hourly_rate: 0,
  is_archived: false
})
const editingId = ref<string | null>(null)

const loadProjects = async () => {
  isLoading.value = true
  try {
    const data = await window.api.settings.getProjects()
    projects.value = (data as any).projects || data || []
  } catch (error: unknown) {
    console.error('Error loading projects:', error)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => loadProjects())

const filteredProjects = computed(() => {
  const query = searchQuery.value.toLowerCase()
  const filtered = projects.value.filter((p) => !p.is_archived)
  if (!query) return filtered
  return filtered.filter((p) => p.name.toLowerCase().includes(query))
})

const archivedCount = computed(() => projects.value.filter((p) => p.is_archived).length)

const openCreateDialog = () => {
  editingId.value = null
  form.value = { name: '', hourly_rate: 0, is_archived: false }
  isDialogOpen.value = true
}

const openEditDialog = (project: Project) => {
  editingId.value = project.id
  form.value = {
    name: project.name,
    hourly_rate: project.hourly_rate ?? 0,
    is_archived: project.is_archived ?? false
  }
  isDialogOpen.value = true
}

const closeDialog = () => {
  isDialogOpen.value = false
}

const saveProject = async () => {
  isSaving.value = true
  try {
    const allProjects = projects.value.map((p) =>
      p.id === editingId.value ? { ...p, name: form.value.name, hourly_rate: Number(form.value.hourly_rate || 0) } : p
    )
    if (!editingId.value) {
      allProjects.push({
        id: crypto.randomUUID(),
        name: form.value.name,
        hourly_rate: Number(form.value.hourly_rate || 0),
        is_archived: false
      })
    }
    await window.api.settings.setProjects(allProjects)
    closeDialog()
    await loadProjects()
  } catch (error: unknown) {
    console.error('Save error:', error)
    showError('Fehler beim Speichern: ' + (error instanceof Error ? error.message : String(error)))
  } finally {
    isSaving.value = false
  }
}

const confirmDelete = (id: string) => {
  projectToDelete.value = id
  isDeleteDialogOpen.value = true
}

const deleteProject = async () => {
  if (!projectToDelete.value) return
  try {
    const archived = projects.value.map((p) =>
      p.id === projectToDelete.value ? { ...p, is_archived: true } : p
    )
    await window.api.settings.setProjects(archived)
    isDeleteDialogOpen.value = false
    projectToDelete.value = null
    showSuccess('Projekt wurde archiviert.')
    await loadProjects()
  } catch (error: unknown) {
    showError('Fehler beim Archivieren: ' + (error instanceof Error ? error.message : String(error)))
  }
}

// Archive button removed - use delete confirmation flow instead for one-way soft delete
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-5xl mx-auto space-y-6">
    <PageHeader
      title="Projekte"
      subtitle="Gruppiere Ausgaben und Rechnungen nach Projekten für eine bessere Übersicht."
    >
      <template #actions>
        <Button @click="openCreateDialog">
          <PhPlus :size="16" aria-hidden="true" />
          Projekt hinzufügen
        </Button>
      </template>
    </PageHeader>

    <!-- Search -->
    <div class="relative max-w-sm">
      <PhMagnifyingGlass :size="16" class="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" aria-hidden="true" />
      <Input
        v-model="searchQuery"
        type="text"
        placeholder="Suchen nach Projektname…"
        class="pl-9"
      />
    </div>

    <!-- Stats -->
    <div v-if="projects.length > 0" class="text-sm text-text-secondary">
      {{ filteredProjects.length }} aktive Projekte
      <template v-if="archivedCount > 0"> · {{ archivedCount }} archiviert</template>
    </div>

    <!-- Table -->
    <div class="flex-1 bg-bg-surface border border-border rounded-lg overflow-hidden">
      <!-- Empty state -->
      <EmptyState
        v-if="!isLoading && projects.length === 0"
        :icon="PhFolderOpen"
        title="Keine Projekte vorhanden"
        description="Füge dein erstes Projekt hinzu."
      >
        <Button @click="openCreateDialog">
          <PhPlus :size="16" />
          Projekt hinzufügen
        </Button>
      </EmptyState>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm border-collapse">
          <thead class="sticky top-0 bg-bg-surface z-10">
            <tr>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Projektname</th>
              <th class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Stundensatz</th>
              <th class="px-4 py-2.5 text-center text-xs font-medium text-text-secondary border-b border-border">Status</th>
              <th class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Aktionen</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="isLoading">
              <tr v-for="i in 6" :key="`skeleton-${i}`" class="border-b border-border-subtle">
                <td v-for="col in 4" :key="`skeleton-${i}-${col}`" class="px-4 py-3">
                  <div class="h-4 bg-bg-hover rounded animate-pulse" />
                </td>
              </tr>
            </template>
            <tr
              v-else
              v-for="project in filteredProjects"
              :key="project.id"
              class="border-b border-border-subtle hover:bg-bg-hover transition-colors duration-100"
            >
              <td class="px-4 py-3 font-medium text-text-primary">{{ project.name }}</td>
              <td class="px-4 py-3 text-right text-text-secondary tabular-nums">{{ Number(project.hourly_rate || 0).toFixed(2) }}</td>
              <td class="px-4 py-3 text-center">
                <span class="inline-flex items-center px-2 py-1 rounded-full bg-success-bg text-success text-xs font-medium">
                  Aktiv
                </span>
              </td>
              <td class="px-4 py-3 text-right">
                <div class="inline-flex items-center gap-1">
                  <IconButton :icon="PhPencil" label="Projekt bearbeiten" @click="openEditDialog(project)" />
                  <IconButton :icon="PhTrash" label="Projekt archivieren" variant="danger" @click="confirmDelete(project.id)" />
                </div>
              </td>
            </tr>
            <tr v-if="!isLoading && filteredProjects.length === 0 && projects.length > 0">
              <td colspan="4" class="px-4 py-12 text-center text-text-muted text-sm">
                Keine Projekte für die aktuelle Suche gefunden.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Create / Edit Dialog -->
    <Modal
      :open="isDialogOpen"
      :title="editingId ? 'Projekt bearbeiten' : 'Neues Projekt'"
      size="md"
      @close="closeDialog"
    >
      <template #body>
        <div class="space-y-5">
          <p class="text-sm text-text-secondary -mt-1">
            Gib einen klaren Projektname ein. Du kannst diesen Namen, um Ausgaben und Rechnungen zu organisieren.
          </p>

          <InputField label="Projektname" required>
            <Input v-model="form.name" placeholder="z.B. Website Redesign, Marketing Q1" autofocus />
          </InputField>

          <InputField label="Stundensatz (CHF)">
            <Input v-model.number="form.hourly_rate" type="number" min="0" step="0.05" placeholder="z.B. 120" />
          </InputField>
        </div>
      </template>
      <template #footer>
        <Button variant="ghost" @click="closeDialog">Abbrechen</Button>
        <Button @click="saveProject" :disabled="!form.name || isSaving" :loading="isSaving">
          Speichern
        </Button>
      </template>
    </Modal>

    <!-- Delete Confirmation Dialog -->
    <Modal
      :open="isDeleteDialogOpen"
      title="Projekt archivieren?"
      size="sm"
      @close="isDeleteDialogOpen = false"
    >
      <template #body>
        <p class="text-sm text-text-secondary leading-relaxed">
          Möchtest du dieses Projekt wirklich archivieren? Bestehende Einträge mit diesem Projekt bleiben erhalten,
          aber das Projekt wird nicht mehr in der Auswahl verfügbar sein.
        </p>
      </template>
      <template #footer>
        <Button variant="ghost" @click="isDeleteDialogOpen = false">Abbrechen</Button>
        <Button variant="danger" @click="deleteProject">Archivieren</Button>
      </template>
    </Modal>
  </div>
</template>

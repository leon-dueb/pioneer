<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Plus, Search, FolderOpen } from 'lucide-vue-next'
import Button from '../components/ui/button/Button.vue'
import Input from '../components/ui/input/Input.vue'
import InputField from '../components/ui/InputField.vue'
import Modal from '../components/ui/Modal.vue'
import EmptyState from '../components/ui/EmptyState.vue'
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
  form.value = { name: '', is_archived: false }
  isDialogOpen.value = true
}

const openEditDialog = (project: Project) => {
  editingId.value = project.id
  form.value = {
    name: project.name,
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
      p.id === editingId.value ? { ...p, name: form.value.name } : p
    )
    if (!editingId.value) {
      allProjects.push({
        id: crypto.randomUUID(),
        name: form.value.name,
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
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text-primary">Projekte</h1>
        <p class="text-sm text-text-secondary mt-1">Organisiere deine Ausgaben und Rechnungen nach Projekten.</p>
      </div>
      <Button @click="openCreateDialog">
        <Plus class="w-4 h-4" aria-hidden="true" />
        Projekt hinzufügen
      </Button>
    </div>

    <!-- Search -->
    <div class="relative max-w-sm">
      <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" aria-hidden="true" />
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
        :icon="FolderOpen"
        title="Keine Projekte vorhanden"
        description="Füge dein erstes Projekt hinzu."
      >
        <Button @click="openCreateDialog">
          <Plus class="w-4 h-4" />
          Projekt hinzufügen
        </Button>
      </EmptyState>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm border-collapse">
          <thead class="sticky top-0 bg-bg-surface z-10">
            <tr>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Projektname</th>
              <th class="px-4 py-2.5 text-center text-xs font-medium text-text-secondary border-b border-border">Status</th>
              <th class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Aktionen</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="isLoading">
              <tr v-for="i in 6" :key="`skeleton-${i}`" class="border-b border-border-subtle">
                <td v-for="col in 3" :key="`skeleton-${i}-${col}`" class="px-4 py-3">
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
              <td class="px-4 py-3 text-center">
                <span class="inline-flex items-center px-2 py-1 rounded-full bg-success-bg text-success text-xs font-medium">
                  Aktiv
                </span>
              </td>
              <td class="px-4 py-3 text-right">
                <div class="inline-flex items-center gap-1">
                  <button
                    @click="openEditDialog(project)"
                    class="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Projekt bearbeiten"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button
                    @click="confirmDelete(project.id)"
                    class="p-1.5 rounded text-text-muted hover:text-danger hover:bg-danger-bg transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label="Projekt archivieren"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!isLoading && filteredProjects.length === 0 && projects.length > 0">
              <td colspan="3" class="px-4 py-12 text-center text-text-muted text-sm">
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

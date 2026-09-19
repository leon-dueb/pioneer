<script setup lang="ts">
// Task 11 (Pioneer refinement): projects editor, extracted from
// Organisation.vue verbatim — see CategoriesSection.vue's header comment for
// why this is a shared component rather than a second copy.
import { ref, computed, onMounted, toRaw } from 'vue'
import { PhPlus, PhPencil, PhTrash, PhArrowCounterClockwise } from '@phosphor-icons/vue'
import Button from '../ui/button/Button.vue'
import IconButton from '../ui/IconButton.vue'
import Input from '../ui/input/Input.vue'
import InputField from '../ui/InputField.vue'
import Modal from '../ui/Modal.vue'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { formatCurrency } from '../../lib/formatters'
import type { Project } from '../../../../shared/types'

const { showError, showSuccess } = useFeedback()
const dialog = useDialog()

const projects = ref<Project[]>([])
const showNewProjectModal = ref(false)
const editingProjectId = ref<string | null>(null)
const projectForm = ref({ name: '', hourly_rate: 0 })
const savingProject = ref(false)
const showArchived = ref(false)

const activeProjects = computed(() => projects.value.filter((p) => !p.is_archived))
const archivedProjects = computed(() => projects.value.filter((p) => p.is_archived))

const loadProjects = async (): Promise<void> => {
  const data = await window.api.settings.getProjects()
  projects.value = (data as unknown as { projects?: Project[] }).projects || data || []
}

defineExpose({ loadProjects })

const saveProjects = async (): Promise<void> => {
  await window.api.settings.setProjects(projects.value.map((p) => ({ ...toRaw(p) })))
}

const openNewProject = (): void => {
  editingProjectId.value = null
  projectForm.value = { name: '', hourly_rate: 0 }
  showNewProjectModal.value = true
}

const openEditProject = (project: Project): void => {
  editingProjectId.value = project.id
  projectForm.value = { name: project.name, hourly_rate: project.hourly_rate ?? 0 }
  showNewProjectModal.value = true
}

const saveProject = async (): Promise<void> => {
  if (!projectForm.value.name.trim()) return
  savingProject.value = true
  try {
    if (editingProjectId.value) {
      const proj = projects.value.find((p) => p.id === editingProjectId.value)
      if (proj) {
        proj.name = projectForm.value.name.trim()
        proj.hourly_rate = Number(projectForm.value.hourly_rate || 0)
      }
    } else {
      projects.value.push({
        id: crypto.randomUUID(),
        name: projectForm.value.name.trim(),
        hourly_rate: Number(projectForm.value.hourly_rate || 0),
        is_archived: false
      })
    }
    await saveProjects()
    showNewProjectModal.value = false
    showSuccess(editingProjectId.value ? 'Projekt aktualisiert.' : 'Projekt erstellt.')
  } catch {
    showError('Fehler beim Speichern des Projekts.')
  } finally {
    savingProject.value = false
  }
}

const confirmArchiveProject = async (id: string): Promise<void> => {
  const confirmed = await dialog.confirm({
    title: 'Projekt archivieren?',
    message:
      'Das Projekt wird archiviert und steht für neue Einträge nicht mehr zur Verfügung. Bestehende Buchungen bleiben erhalten und weiterhin sichtbar.',
    confirmText: 'Archivieren',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!confirmed) return

  try {
    const proj = projects.value.find((p) => p.id === id)
    if (proj) proj.is_archived = true
    await saveProjects()
    showSuccess('Projekt archiviert.')
  } catch {
    showError('Fehler beim Archivieren.')
  }
}

const unarchiveProject = async (project: Project): Promise<void> => {
  project.is_archived = false
  await saveProjects()
  showSuccess('Projekt reaktiviert.')
}

onMounted(loadProjects)
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <p class="text-sm text-text-secondary">
        {{ activeProjects.length }} aktive Projekte<template v-if="archivedProjects.length > 0">
          · {{ archivedProjects.length }} archiviert</template
        >
      </p>
      <Button variant="secondary" size="sm" @click="openNewProject">
        <PhPlus :size="15" />
        Projekt
      </Button>
    </div>

    <div class="bg-bg-surface border border-border-subtle ui-card rounded-lg overflow-hidden">
      <table class="w-full text-sm border-collapse">
        <thead>
          <tr>
            <th
              class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border-subtle"
            >
              Projektname
            </th>
            <th
              class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border-subtle"
            >
              Stundensatz
            </th>
            <th
              class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border-subtle"
            >
              Aktionen
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="project in activeProjects"
            :key="project.id"
            class="border-b border-border-subtle last:border-0 hover:bg-bg-hover transition-colors"
          >
            <td class="px-4 py-3 font-medium text-text-primary">{{ project.name }}</td>
            <td class="px-4 py-3 text-right text-text-secondary tabular-nums">
              {{ formatCurrency(project.hourly_rate || 0) }}
            </td>
            <td class="px-4 py-3 text-right">
              <div class="inline-flex items-center gap-1">
                <IconButton
                  :icon="PhPencil"
                  label="Projekt bearbeiten"
                  @click="openEditProject(project)"
                />
                <IconButton
                  :icon="PhTrash"
                  label="Projekt archivieren"
                  variant="danger"
                  @click="confirmArchiveProject(project.id)"
                />
              </div>
            </td>
          </tr>
          <tr v-if="activeProjects.length === 0">
            <td colspan="3" class="px-4 py-10 text-center text-text-muted text-sm">
              Noch keine Projekte vorhanden.
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="archivedProjects.length > 0">
      <button
        type="button"
        class="text-xs text-text-muted hover:text-text-primary transition-colors"
        @click="showArchived = !showArchived"
      >
        {{
          showArchived
            ? 'Archivierte ausblenden'
            : `${archivedProjects.length} archivierte Projekt(e) anzeigen`
        }}
      </button>
      <div
        v-if="showArchived"
        class="mt-2 bg-bg-surface border border-border-subtle rounded-lg overflow-hidden"
      >
        <table class="w-full text-sm border-collapse">
          <tbody>
            <tr
              v-for="project in archivedProjects"
              :key="project.id"
              class="border-b border-border-subtle last:border-0"
            >
              <td class="px-4 py-2.5 text-text-muted">{{ project.name }}</td>
              <td class="px-4 py-2.5 text-right">
                <Button variant="ghost" size="sm" @click="unarchiveProject(project)">
                  <PhArrowCounterClockwise :size="14" class="mr-1" />
                  Reaktivieren
                </Button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Project modal -->
    <Modal
      :open="showNewProjectModal"
      :title="editingProjectId ? 'Projekt bearbeiten' : 'Neues Projekt'"
      size="sm"
      @close="showNewProjectModal = false"
    >
      <template #body>
        <InputField label="Projektname *">
          <Input v-model="projectForm.name" placeholder="z.B. Website Redesign" autofocus />
        </InputField>
        <InputField label="Stundensatz (CHF)">
          <Input
            v-model.number="projectForm.hourly_rate"
            type="number"
            min="0"
            step="0.05"
            placeholder="z.B. 120"
          />
        </InputField>
      </template>
      <template #footer>
        <Button variant="ghost" @click="showNewProjectModal = false">Abbrechen</Button>
        <Button
          variant="primary"
          :disabled="!projectForm.name.trim() || savingProject"
          :loading="savingProject"
          @click="saveProject"
        >
          {{ editingProjectId ? 'Speichern' : 'Erstellen' }}
        </Button>
      </template>
    </Modal>
  </div>
</template>

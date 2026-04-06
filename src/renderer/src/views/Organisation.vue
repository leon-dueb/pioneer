<script setup lang="ts">
import { ref, computed, onMounted, toRaw } from 'vue'
import { PhPlus, PhFolderOpen, PhTag, PhPencil, PhTrash } from '@phosphor-icons/vue'
import Button from '../components/ui/button/Button.vue'
import IconButton from '../components/ui/IconButton.vue'
import Input from '../components/ui/input/Input.vue'
import InputField from '../components/ui/InputField.vue'
import Modal from '../components/ui/Modal.vue'
import PageHeader from '../components/PageHeader.vue'
import { useFeedback } from '../composables/useFeedback'
import type { Category, Project } from '../../../shared/types'

const { showError, showSuccess } = useFeedback()

// ── Tab state ───────────────────────────────────────────────────────────────
const activeTab = ref<'categories' | 'projects'>('categories')

// ── Categories ──────────────────────────────────────────────────────────────
const categories = ref<Category[]>([])
const showNewCategoryModal = ref(false)
const editingCategory = ref<{ index: number; name: string; is_deductible: boolean } | null>(null)
const newCategoryForm = ref({ name: '', is_deductible: true })
const savingCategory = ref(false)

const activeCategories = computed(() => categories.value.filter((c) => !c.is_archived))

const loadCategories = async () => {
  categories.value = await window.api.settings.getCategories()
}

const saveCategories = async () => {
  await window.api.settings.setCategories(toRaw(categories.value).map((c) => ({ ...c })))
}

const openNewCategory = () => {
  editingCategory.value = null
  newCategoryForm.value = { name: '', is_deductible: true }
  showNewCategoryModal.value = true
}

const openEditCategory = (index: number, cat: Category) => {
  editingCategory.value = { index, name: cat.name, is_deductible: cat.is_deductible }
  newCategoryForm.value = { name: cat.name, is_deductible: cat.is_deductible }
  showNewCategoryModal.value = true
}

const saveCategory = async () => {
  if (!newCategoryForm.value.name.trim()) return
  savingCategory.value = true
  try {
    if (editingCategory.value !== null) {
      const activeCats = activeCategories.value
      const cat = activeCats[editingCategory.value.index]
      if (cat) {
        cat.name = newCategoryForm.value.name.trim()
        cat.is_deductible = newCategoryForm.value.is_deductible
      }
    } else {
      categories.value.push({
        name: newCategoryForm.value.name.trim(),
        is_deductible: newCategoryForm.value.is_deductible,
        is_archived: false,
      })
    }
    await saveCategories()
    showNewCategoryModal.value = false
    showSuccess(editingCategory.value ? 'Kategorie aktualisiert.' : 'Kategorie erstellt.')
  } catch {
    showError('Fehler beim Speichern der Kategorie.')
  } finally {
    savingCategory.value = false
  }
}

const archiveCategory = async (index: number) => {
  const activeCats = activeCategories.value
  const cat = activeCats[index]
  if (cat) {
    cat.is_archived = true
    await saveCategories()
    showSuccess('Kategorie archiviert.')
  }
}

const toggleDeductible = async (index: number) => {
  const activeCats = activeCategories.value
  const cat = activeCats[index]
  if (cat) {
    cat.is_deductible = !cat.is_deductible
    await saveCategories()
  }
}

// ── Projects ─────────────────────────────────────────────────────────────────
const projects = ref<Project[]>([])
const showNewProjectModal = ref(false)
const editingProjectId = ref<string | null>(null)
const projectForm = ref({ name: '', hourly_rate: 0 })
const savingProject = ref(false)
const projectToArchive = ref<string | null>(null)
const showArchiveConfirm = ref(false)

const activeProjects = computed(() => projects.value.filter((p) => !p.is_archived))
const archivedCount = computed(() => projects.value.filter((p) => p.is_archived).length)

const loadProjects = async () => {
  const data = await window.api.settings.getProjects()
  projects.value = (data as any).projects || data || []
}

const saveProjects = async () => {
  await window.api.settings.setProjects(projects.value.map((p) => ({ ...toRaw(p) })))
}

const openNewProject = () => {
  editingProjectId.value = null
  projectForm.value = { name: '', hourly_rate: 0 }
  showNewProjectModal.value = true
}

const openEditProject = (project: Project) => {
  editingProjectId.value = project.id
  projectForm.value = { name: project.name, hourly_rate: project.hourly_rate ?? 0 }
  showNewProjectModal.value = true
}

const saveProject = async () => {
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
        is_archived: false,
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

const confirmArchiveProject = (id: string) => {
  projectToArchive.value = id
  showArchiveConfirm.value = true
}

const archiveProject = async () => {
  if (!projectToArchive.value) return
  try {
    const proj = projects.value.find((p) => p.id === projectToArchive.value)
    if (proj) proj.is_archived = true
    await saveProjects()
    showArchiveConfirm.value = false
    projectToArchive.value = null
    showSuccess('Projekt archiviert.')
  } catch {
    showError('Fehler beim Archivieren.')
  }
}

onMounted(async () => {
  await Promise.all([loadCategories(), loadProjects()])
})
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-4xl mx-auto space-y-6">
    <PageHeader
      title="Organisation"
      subtitle="Kategorien für Ausgaben (steuerlich relevant) und Projekte für die Auswertung."
    />

    <!-- Tabs -->
    <div class="flex items-center border-b border-border">
      <button
        v-for="tab in [{ id: 'categories', label: 'Kategorien', icon: PhTag }, { id: 'projects', label: 'Projekte', icon: PhFolderOpen }]"
        :key="tab.id"
        @click="activeTab = tab.id as 'categories' | 'projects'"
        class="flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px"
        :class="
          activeTab === tab.id
            ? 'border-accent text-accent'
            : 'border-transparent text-text-secondary hover:text-text-primary'
        "
      >
        <component :is="tab.icon" :size="15" />
        {{ tab.label }}
        <span class="text-xs bg-bg-hover px-1.5 py-0.5 rounded-full text-text-muted">
          {{ tab.id === 'categories' ? activeCategories.length : activeProjects.length }}
        </span>
      </button>
    </div>

    <!-- Categories tab -->
    <div v-if="activeTab === 'categories'" class="flex-1 flex flex-col space-y-4">
      <div class="flex items-center justify-between">
        <p class="text-sm text-text-secondary">
          Abziehbare Kategorien fliessen in den Jahresabschluss ein.
        </p>
        <Button variant="secondary" size="sm" @click="openNewCategory">
          <PhPlus :size="15" />
          Kategorie
        </Button>
      </div>

      <div class="bg-bg-surface border border-border rounded-lg overflow-hidden">
        <table class="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Name</th>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Steuer</th>
              <th class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Aktionen</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(cat, index) in activeCategories"
              :key="cat.name"
              class="border-b border-border-subtle last:border-0 hover:bg-bg-hover transition-colors"
            >
              <td class="px-4 py-3 font-medium text-text-primary">{{ cat.name }}</td>
              <td class="px-4 py-3">
                <button
                  @click="toggleDeductible(index)"
                  class="text-xs px-2.5 py-1 rounded-full border transition-colors"
                  :class="
                    cat.is_deductible
                      ? 'bg-success-bg text-success border-success/30 hover:opacity-75'
                      : 'bg-bg text-text-muted border-border hover:text-text-primary'
                  "
                >
                  {{ cat.is_deductible ? 'Abziehbar' : 'Nicht abziehbar' }}
                </button>
              </td>
              <td class="px-4 py-3 text-right">
                <div class="inline-flex items-center gap-1">
                  <IconButton :icon="PhPencil" label="Kategorie bearbeiten" @click="openEditCategory(index, cat)" />
                  <IconButton :icon="PhTrash" label="Kategorie archivieren" variant="danger" @click="archiveCategory(index)" />
                </div>
              </td>
            </tr>
            <tr v-if="activeCategories.length === 0">
              <td colspan="3" class="px-4 py-10 text-center text-text-muted text-sm">
                Noch keine Kategorien vorhanden.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Projects tab -->
    <div v-else class="flex-1 flex flex-col space-y-4">
      <div class="flex items-center justify-between">
        <p class="text-sm text-text-secondary">
          {{ activeProjects.length }} aktive Projekte<template v-if="archivedCount > 0"> · {{ archivedCount }} archiviert</template>
        </p>
        <Button variant="secondary" size="sm" @click="openNewProject">
          <PhPlus :size="15" />
          Projekt
        </Button>
      </div>

      <div class="bg-bg-surface border border-border rounded-lg overflow-hidden">
        <table class="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th class="px-4 py-2.5 text-left text-xs font-medium text-text-secondary border-b border-border">Projektname</th>
              <th class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Stundensatz</th>
              <th class="px-4 py-2.5 text-right text-xs font-medium text-text-secondary border-b border-border">Aktionen</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="project in activeProjects"
              :key="project.id"
              class="border-b border-border-subtle last:border-0 hover:bg-bg-hover transition-colors"
            >
              <td class="px-4 py-3 font-medium text-text-primary">{{ project.name }}</td>
              <td class="px-4 py-3 text-right text-text-secondary tabular-nums">{{ Number(project.hourly_rate || 0).toFixed(2) }}</td>
              <td class="px-4 py-3 text-right">
                <div class="inline-flex items-center gap-1">
                  <IconButton :icon="PhPencil" label="Projekt bearbeiten" @click="openEditProject(project)" />
                  <IconButton :icon="PhTrash" label="Projekt archivieren" variant="danger" @click="confirmArchiveProject(project.id)" />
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
    </div>

    <!-- Category modal -->
    <Modal
      :open="showNewCategoryModal"
      :title="editingCategory ? 'Kategorie bearbeiten' : 'Neue Kategorie'"
      size="sm"
      @close="showNewCategoryModal = false"
    >
      <template #body>
        <div class="space-y-4">
          <InputField label="Name *">
            <Input v-model="newCategoryForm.name" placeholder="z.B. Büromaterial" autofocus />
          </InputField>
          <label class="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              v-model="newCategoryForm.is_deductible"
              class="rounded border-border text-accent focus:ring-accent"
            />
            <span class="text-sm text-text-primary">Steuerlich abziehbar</span>
          </label>
        </div>
      </template>
      <template #footer>
        <Button variant="ghost" @click="showNewCategoryModal = false">Abbrechen</Button>
        <Button
          variant="primary"
          :disabled="!newCategoryForm.name.trim() || savingCategory"
          :loading="savingCategory"
          @click="saveCategory"
        >
          {{ editingCategory ? 'Speichern' : 'Erstellen' }}
        </Button>
      </template>
    </Modal>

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
          <Input v-model.number="projectForm.hourly_rate" type="number" min="0" step="0.05" placeholder="z.B. 120" />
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

    <!-- Archive project confirm -->
    <Modal
      :open="showArchiveConfirm"
      title="Projekt archivieren?"
      size="sm"
      @close="showArchiveConfirm = false"
    >
      <template #body>
        <p class="text-sm text-text-secondary leading-relaxed">
          Das Projekt wird archiviert und steht für neue Einträge nicht mehr zur Verfügung. Bestehende Buchungen bleiben erhalten.
        </p>
      </template>
      <template #footer>
        <Button variant="ghost" @click="showArchiveConfirm = false">Abbrechen</Button>
        <Button variant="danger" @click="archiveProject">Archivieren</Button>
      </template>
    </Modal>
  </div>
</template>

<script setup lang="ts">
// Task 11 (Pioneer refinement): categories editor, extracted from
// Organisation.vue verbatim (same logic, same IPC calls) so Settings.vue and
// Organisation.vue render the exact same implementation instead of two
// editors that could drift — see the Task 11 report for why both routes
// still exist (router.ts is lead-owned; this component makes them safe to
// keep side by side until the lead decides to remove one).
//
// Archived categories are intentionally never deleted from the underlying
// list — is_archived just hides them from `activeCategories` (used here and
// by every category picker elsewhere) while leaving old transactions that
// still reference the name fully readable, per the plan's "archived
// categories remain displayable/filterable on old entries" requirement.
import { ref, computed, onMounted, toRaw } from 'vue'
import { PhPlus, PhPencil, PhTrash, PhArrowCounterClockwise } from '@phosphor-icons/vue'
import Button from '../ui/Button.vue'
import IconButton from '../ui/IconButton.vue'
import Input from '../ui/input/Input.vue'
import InputField from '../ui/InputField.vue'
import Modal from '../ui/Modal.vue'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import type { Category } from '../../../../shared/types'

const { showError, showSuccess } = useFeedback()
const dialog = useDialog()

const categories = ref<Category[]>([])
const showNewCategoryModal = ref(false)
const editingCategory = ref<{ index: number; name: string; is_deductible: boolean } | null>(null)
const newCategoryForm = ref({ name: '', is_deductible: true })
const savingCategory = ref(false)
const showArchived = ref(false)

const activeCategories = computed(() => categories.value.filter((c) => !c.is_archived))
const archivedCategories = computed(() => categories.value.filter((c) => c.is_archived))

const loadCategories = async (): Promise<void> => {
  categories.value = await window.api.settings.getCategories()
}

defineExpose({ loadCategories })

const saveCategories = async (): Promise<void> => {
  await window.api.settings.setCategories(toRaw(categories.value).map((c) => ({ ...c })))
}

const openNewCategory = (): void => {
  editingCategory.value = null
  newCategoryForm.value = { name: '', is_deductible: true }
  showNewCategoryModal.value = true
}

const openEditCategory = (index: number, cat: Category): void => {
  editingCategory.value = { index, name: cat.name, is_deductible: cat.is_deductible }
  newCategoryForm.value = { name: cat.name, is_deductible: cat.is_deductible }
  showNewCategoryModal.value = true
}

const saveCategory = async (): Promise<void> => {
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
        is_archived: false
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

const archiveCategory = async (index: number): Promise<void> => {
  const confirmed = await dialog.confirm({
    title: 'Kategorie archivieren?',
    message:
      'Die Kategorie wird archiviert und steht für neue Einträge nicht mehr zur Verfügung. Bestehende Buchungen bleiben erhalten und weiterhin sichtbar.',
    confirmText: 'Archivieren',
    cancelText: 'Abbrechen',
    variant: 'default'
  })
  if (!confirmed) return

  const activeCats = activeCategories.value
  const cat = activeCats[index]
  if (cat) {
    cat.is_archived = true
    await saveCategories()
    showSuccess('Kategorie archiviert.')
  }
}

const unarchiveCategory = async (cat: Category): Promise<void> => {
  cat.is_archived = false
  await saveCategories()
  showSuccess('Kategorie reaktiviert.')
}

const toggleDeductible = async (index: number): Promise<void> => {
  const activeCats = activeCategories.value
  const cat = activeCats[index]
  if (cat) {
    cat.is_deductible = !cat.is_deductible
    await saveCategories()
  }
}

onMounted(loadCategories)
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <p class="text-small text-ink-2">
        Abziehbare Kategorien fliessen in den Jahresabschluss ein.
      </p>
      <Button size="sm" @click="openNewCategory">
        <PhPlus :size="15" />
        Kategorie
      </Button>
    </div>

    <div class="bg-surface border border-line-subtle rounded-md rounded-md overflow-hidden">
      <table class="w-full text-small border-collapse">
        <thead>
          <tr>
            <th
              class="px-4 py-2.5 text-left text-label font-medium text-ink-2 border-b border-line-subtle"
            >
              Name
            </th>
            <th
              class="px-4 py-2.5 text-left text-label font-medium text-ink-2 border-b border-line-subtle"
            >
              Steuer
            </th>
            <th
              class="px-4 py-2.5 text-right text-label font-medium text-ink-2 border-b border-line-subtle"
            >
              Aktionen
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(cat, index) in activeCategories"
            :key="cat.name"
            class="border-b border-line-subtle last:border-0 hover:bg-hover transition-colors"
          >
            <td class="px-4 py-3 font-medium text-ink">{{ cat.name }}</td>
            <td class="px-4 py-3">
              <button
                type="button"
                class="text-label px-2.5 py-1 rounded-full border transition-colors"
                :class="
                  cat.is_deductible
                    ? 'bg-positive-wash text-positive border-positive/30 hover:opacity-75'
                    : 'bg-canvas text-ink-3 border-line hover:text-ink'
                "
                @click="toggleDeductible(index)"
              >
                {{ cat.is_deductible ? 'Abziehbar' : 'Nicht abziehbar' }}
              </button>
            </td>
            <td class="px-4 py-3 text-right">
              <div class="inline-flex items-center gap-1">
                <IconButton
                  size="sm"
                  :icon="PhPencil"
                  label="Kategorie bearbeiten"
                  @click="openEditCategory(index, cat)"
                />
                <IconButton
                  size="sm"
                  :icon="PhTrash"
                  label="Kategorie archivieren"
                  variant="danger"
                  @click="archiveCategory(index)"
                />
              </div>
            </td>
          </tr>
          <tr v-if="activeCategories.length === 0">
            <td colspan="3" class="px-4 py-10 text-center text-ink-3 text-small">
              Noch keine Kategorien vorhanden.
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="archivedCategories.length > 0">
      <button
        type="button"
        class="text-label text-ink-3 hover:text-ink transition-colors"
        @click="showArchived = !showArchived"
      >
        {{
          showArchived
            ? 'Archivierte ausblenden'
            : `${archivedCategories.length} archivierte Kategorie(n) anzeigen`
        }}
      </button>
      <div
        v-if="showArchived"
        class="mt-2 bg-surface border border-line-subtle rounded-md overflow-hidden"
      >
        <table class="w-full text-small border-collapse">
          <tbody>
            <tr
              v-for="cat in archivedCategories"
              :key="cat.name"
              class="border-b border-line-subtle last:border-0"
            >
              <td class="px-4 py-2.5 text-ink-3">{{ cat.name }}</td>
              <td class="px-4 py-2.5 text-right">
                <Button variant="ghost" size="sm" @click="unarchiveCategory(cat)">
                  <PhArrowCounterClockwise :size="14" class="mr-1" />
                  Reaktivieren
                </Button>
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
              v-model="newCategoryForm.is_deductible"
              type="checkbox"
              class="rounded-sm border-line text-signal-text focus:ring-focus-ring"
            />
            <span class="text-small text-ink">Steuerlich abziehbar</span>
          </label>
        </div>
      </template>
      <template #footer>
        <Button variant="ghost" @click="showNewCategoryModal = false">Abbrechen</Button>
        <Button
          variant="signal"
          :disabled="!newCategoryForm.name.trim() || savingCategory"
          :loading="savingCategory"
          @click="saveCategory"
        >
          {{ editingCategory ? 'Speichern' : 'Erstellen' }}
        </Button>
      </template>
    </Modal>
  </div>
</template>

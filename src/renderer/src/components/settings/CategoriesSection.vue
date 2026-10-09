<script setup lang="ts">
// Archiving only hides a category from the pickers; transactions that use it keep showing it,
// which is why categories are never deleted.
import { computed, onMounted, ref } from 'vue'
import { PhPlus } from '@phosphor-icons/vue'
import { useFeedback } from '../../composables/useFeedback'
import Button from '../ui/Button.vue'
import Checkbox from '../ui/Checkbox.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Sheet from '../ui/Sheet.vue'
import StatusPill from '../ui/StatusPill.vue'
import type { Category } from '../../../../shared/types'
import { errorMessage } from '../../lib/error-message'

const { showError, showSuccess } = useFeedback()

const categories = ref<Category[]>([])
const sheetOpen = ref(false)
const editing = ref<Category | null>(null)
const form = ref({ name: '', is_deductible: true })
const saving = ref(false)
// The form as the sheet opened with it; closing a changed form asks first.
const baseline = ref('')
const dirty = computed(() => JSON.stringify(form.value) !== baseline.value)

const sorted = computed(() => [
  ...categories.value.filter((c) => !c.is_archived),
  ...categories.value.filter((c) => c.is_archived)
])

// Bookings store the category name itself, so a rename leaves them on the old one. The sheet
// says so when the edited category is in use; nothing is rewritten.
const usageCount = ref(0)
const renameNote = computed(() => {
  const saved = editing.value?.name
  if (!saved || usageCount.value === 0) return ''
  const next = form.value.name.trim()
  return next && next !== saved ? `Bestehende Buchungen behalten den alten Namen „${saved}“.` : ''
})

const nameError = computed(() => {
  const name = form.value.name.trim().toLowerCase()
  const taken = categories.value.some(
    (c) => c !== editing.value && c.name.trim().toLowerCase() === name
  )
  return name && taken ? 'Diese Kategorie gibt es schon. Wähle einen anderen Namen.' : ''
})

async function load(): Promise<void> {
  try {
    categories.value = await window.api.settings.getCategories()
  } catch (error) {
    showError(`Kategorien nicht lesbar: ${errorMessage(error)}`)
  }
}

onMounted(load)

async function persist(next: Category[]): Promise<void> {
  await window.api.settings.setCategories(next.map((c) => ({ ...c })))
  categories.value = next
}

function open(category: Category | null): void {
  editing.value = category
  form.value = category
    ? { name: category.name, is_deductible: category.is_deductible }
    : { name: '', is_deductible: true }
  baseline.value = JSON.stringify(form.value)
  sheetOpen.value = true
  usageCount.value = 0
  if (category) void loadUsage(category)
}

async function loadUsage(category: Category): Promise<void> {
  try {
    const count = await window.api.transactions.countByCategory(category.name)
    if (editing.value === category) usageCount.value = count
  } catch {
    // Only the hint depends on it; without a count the sheet simply shows none.
  }
}

async function save(): Promise<void> {
  const name = form.value.name.trim()
  if (!name || nameError.value || saving.value) return
  saving.value = true
  try {
    const changes = { name, is_deductible: form.value.is_deductible }
    await persist(
      editing.value
        ? categories.value.map((c) => (c === editing.value ? { ...c, ...changes } : c))
        : [...categories.value, { ...changes, is_archived: false }]
    )
    showSuccess(editing.value ? 'Kategorie gespeichert.' : 'Kategorie hinzugefügt.')
    sheetOpen.value = false
  } catch (error) {
    showError(`Speichern fehlgeschlagen: ${errorMessage(error)}`)
  } finally {
    saving.value = false
  }
}

async function setArchived(is_archived: boolean): Promise<void> {
  const target = editing.value
  if (!target) return
  try {
    await persist(categories.value.map((c) => (c === target ? { ...c, is_archived } : c)))
    showSuccess(is_archived ? 'Kategorie archiviert.' : 'Kategorie reaktiviert.')
    sheetOpen.value = false
  } catch (error) {
    showError(`Ändern fehlgeschlagen: ${errorMessage(error)}`)
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-end justify-between gap-4">
      <div>
        <h3 class="text-body font-semibold text-ink">Kategorien</h3>
        <p class="mt-1 text-small text-ink-2">
          Abziehbare Kategorien fliessen in den Jahresabschluss ein.
        </p>
      </div>
      <Button :icon="PhPlus" @click="open(null)">Kategorie hinzufügen</Button>
    </div>

    <ul
      class="divide-y divide-line-subtle overflow-hidden rounded-md border border-line bg-surface"
    >
      <li v-for="category in sorted" :key="category.name">
        <button
          type="button"
          class="flex h-row w-full items-center gap-3 px-3 text-left transition-colors duration-hover ease-out hover:bg-hover"
          @click="open(category)"
        >
          <span
            class="min-w-0 flex-1 truncate text-body"
            :class="category.is_archived ? 'text-ink-2' : 'text-ink'"
          >
            {{ category.name }}
          </span>
          <StatusPill v-if="category.is_archived">Archiviert</StatusPill>
          <span class="w-32 shrink-0 text-right text-small text-ink-2">
            {{ category.is_deductible ? 'Abziehbar' : 'Nicht abziehbar' }}
          </span>
        </button>
      </li>
      <li v-if="sorted.length === 0" class="px-3 py-8 text-center text-small text-ink-3">
        Noch keine Kategorien.
      </li>
    </ul>

    <Sheet
      v-model:open="sheetOpen"
      :dirty="dirty"
      :title="editing ? 'Kategorie bearbeiten' : 'Kategorie hinzufügen'"
    >
      <form id="category-form" class="space-y-4" novalidate @submit.prevent="save">
        <Field label="Name" required :error="nameError" :help="renameNote">
          <Input v-model="form.name" placeholder="z.B. Büromaterial" data-autofocus />
        </Field>
        <Checkbox v-model="form.is_deductible">Steuerlich abziehbar</Checkbox>
      </form>

      <template #footer>
        <Button
          v-if="editing"
          variant="ghost"
          class="mr-auto"
          @click="setArchived(!editing.is_archived)"
        >
          {{ editing.is_archived ? 'Reaktivieren' : 'Archivieren' }}
        </Button>
        <Button variant="ghost" @click="sheetOpen = false">Abbrechen</Button>
        <Button
          type="submit"
          form="category-form"
          variant="signal"
          :disabled="!form.name.trim() || !!nameError"
          :loading="saving"
        >
          Speichern
        </Button>
      </template>
    </Sheet>
  </div>
</template>

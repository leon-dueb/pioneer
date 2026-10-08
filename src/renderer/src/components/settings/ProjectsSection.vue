<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { PhPlus } from '@phosphor-icons/vue'
import { useFeedback } from '../../composables/useFeedback'
import { formatCurrency } from '../../lib/formatters'
import Button from '../ui/Button.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Sheet from '../ui/Sheet.vue'
import StatusPill from '../ui/StatusPill.vue'
import type { Project } from '../../../../shared/types'
import { errorMessage } from '../../lib/error-message'

const { showError, showSuccess } = useFeedback()

const projects = ref<Project[]>([])
const sheetOpen = ref(false)
const editingId = ref<string | null>(null)
// The number input hands back '' while it is empty.
const form = ref<{ name: string; hourly_rate: number | string }>({ name: '', hourly_rate: '' })
const saving = ref(false)
// The form as the sheet opened with it; closing a changed form asks first.
const baseline = ref('')
const dirty = computed(() => JSON.stringify(form.value) !== baseline.value)

// The form skips native validation (it would reject rates like 120.12), so check the rate here.
const rateError = computed(() => {
  const rate = form.value.hourly_rate
  return rate === '' || (Number.isFinite(Number(rate)) && Number(rate) >= 0)
    ? ''
    : 'Gib den Stundensatz als Betrag ab 0 ein, z.B. 120.'
})

const editing = computed(() => projects.value.find((p) => p.id === editingId.value) ?? null)

const sorted = computed(() => [
  ...projects.value.filter((p) => !p.is_archived),
  ...projects.value.filter((p) => p.is_archived)
])

async function load(): Promise<void> {
  try {
    projects.value = (await window.api.settings.getProjects()) ?? []
  } catch (error) {
    showError(`Projekte nicht lesbar: ${errorMessage(error)}`)
  }
}

onMounted(load)

async function persist(next: Project[]): Promise<void> {
  await window.api.settings.setProjects(next.map((p) => ({ ...p })))
  projects.value = next
}

function open(project: Project | null): void {
  editingId.value = project?.id ?? null
  form.value = {
    name: project?.name ?? '',
    hourly_rate: project?.hourly_rate ? project.hourly_rate : ''
  }
  baseline.value = JSON.stringify(form.value)
  sheetOpen.value = true
}

async function save(): Promise<void> {
  const name = form.value.name.trim()
  if (!name || rateError.value || saving.value) return
  saving.value = true
  try {
    const changes = { name, hourly_rate: Number(form.value.hourly_rate || 0) }
    await persist(
      editingId.value
        ? projects.value.map((p) => (p.id === editingId.value ? { ...p, ...changes } : p))
        : [...projects.value, { id: crypto.randomUUID(), ...changes, is_archived: false }]
    )
    showSuccess(editingId.value ? 'Projekt gespeichert.' : 'Projekt hinzugefügt.')
    sheetOpen.value = false
  } catch (error) {
    showError(`Speichern fehlgeschlagen: ${errorMessage(error)}`)
  } finally {
    saving.value = false
  }
}

async function setArchived(is_archived: boolean): Promise<void> {
  const id = editingId.value
  if (!id) return
  try {
    await persist(projects.value.map((p) => (p.id === id ? { ...p, is_archived } : p)))
    showSuccess(is_archived ? 'Projekt archiviert.' : 'Projekt reaktiviert.')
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
        <h3 class="text-body font-semibold text-ink">Projekte</h3>
        <p class="mt-1 text-small text-ink-2">
          Der Stundensatz gilt, wenn du Zeiteinträge in Rechnung stellst.
        </p>
      </div>
      <Button :icon="PhPlus" @click="open(null)">Projekt hinzufügen</Button>
    </div>

    <ul
      class="divide-y divide-line-subtle overflow-hidden rounded-md border border-line bg-surface"
    >
      <li v-for="project in sorted" :key="project.id">
        <button
          type="button"
          class="flex h-row w-full items-center gap-3 px-3 text-left transition-colors duration-hover ease-out hover:bg-hover"
          @click="open(project)"
        >
          <span
            class="min-w-0 flex-1 truncate text-body"
            :class="project.is_archived ? 'text-ink-2' : 'text-ink'"
          >
            {{ project.name }}
          </span>
          <StatusPill v-if="project.is_archived">Archiviert</StatusPill>
          <span class="w-32 shrink-0 text-right text-small text-ink-2 tabular">
            {{ project.hourly_rate ? `${formatCurrency(project.hourly_rate)} / h` : 'Kein Satz' }}
          </span>
        </button>
      </li>
      <li v-if="sorted.length === 0" class="px-3 py-8 text-center text-small text-ink-3">
        Noch keine Projekte.
      </li>
    </ul>

    <Sheet
      v-model:open="sheetOpen"
      :dirty="dirty"
      :title="editing ? 'Projekt bearbeiten' : 'Projekt hinzufügen'"
    >
      <form id="project-form" class="space-y-4" novalidate @submit.prevent="save">
        <Field label="Name" required>
          <Input v-model="form.name" placeholder="z.B. Website Redesign" data-autofocus />
        </Field>
        <Field label="Stundensatz" :error="rateError">
          <Input
            v-model.number="form.hourly_rate"
            amount
            type="number"
            min="0"
            placeholder="z.B. 120"
          />
        </Field>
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
          form="project-form"
          variant="signal"
          :disabled="!form.name.trim() || !!rateError"
          :loading="saving"
        >
          Speichern
        </Button>
      </template>
    </Sheet>
  </div>
</template>

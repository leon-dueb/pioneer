<script setup lang="ts">
import { todayIso } from '../../lib/dates'
import { computed, onMounted, ref } from 'vue'
import { PhFloppyDisk, PhTrash } from '@phosphor-icons/vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { Project } from '../../../../shared/types'
import { activeYear } from '../../composables/useAppState'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import Button from '../../components/ui/Button.vue'
import DatePicker from '../../components/ui/DatePicker.vue'
import Select from '../../components/ui/Select.vue'
import type { SelectOption } from '../../components/ui/Select.vue'
import Field from '../../components/ui/Field.vue'
import Input from '../../components/ui/Input.vue'
import PageShell from '../../components/ui/PageShell.vue'
import Textarea from '../../components/ui/Textarea.vue'
import { useShortcut } from '../../composables/useShortcuts'
import { refreshTrashCount } from '../../composables/useTrashCount'

const route = useRoute()
const router = useRouter()
const dialog = useDialog()
const { showError, showInfo, showSuccess } = useFeedback()

const loading = ref(false)
const saving = ref(false)
const deleting = ref(false)
const projects = ref<Project[]>([])

const getDefaultDate = () => {
  const now = new Date()
  if (activeYear.value === now.getFullYear()) {
    return todayIso(now)
  }
  return `${activeYear.value}-01-01`
}

const form = ref({
  date: getDefaultDate(),
  project_id: '',
  minutes: 30,
  note: ''
})

let initialFormSnapshot = JSON.stringify(form.value)

const entryId = computed(() => {
  const raw = route.params.id
  if (!raw) return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
})

const isEditMode = computed(() => entryId.value !== null)

const hasUnsavedChanges = computed(() => JSON.stringify(form.value) !== initialFormSnapshot)

const projectOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Projekt wählen' },
  ...projects.value
    .filter((project) => !project.is_archived || project.id === form.value.project_id)
    .map((project) => ({ value: project.id, label: project.name }))
])

const canSave = computed(() => {
  const minutes = Number(form.value.minutes)
  return !!form.value.date && !!form.value.project_id && Number.isInteger(minutes) && minutes > 0
})

const loadDependencies = async () => {
  // All projects: an entry on a since-archived project keeps showing (and saving) its project.
  projects.value = await window.api.settings.getProjects()
  const firstActive = projects.value.find((project) => !project.is_archived)
  if (!isEditMode.value && firstActive && !form.value.project_id) {
    form.value.project_id = firstActive.id
  }
}

const loadEntry = async () => {
  if (!entryId.value) return

  const entry = await window.api.timeTracking.get(entryId.value)
  if (!entry) {
    showError('Zeiteintrag wurde nicht gefunden.')
    await router.push('/time-tracking')
    return
  }

  form.value = {
    date: entry.date,
    project_id: entry.project_id || '',
    minutes: entry.minutes,
    note: entry.note || ''
  }
}

const saveEntry = async () => {
  if (saving.value) return
  if (!canSave.value) {
    showError('Bitte Datum, Projekt und gültige Minuten angeben.')
    return
  }

  saving.value = true
  try {
    const payload = {
      date: form.value.date,
      project_id: form.value.project_id,
      minutes: Number(form.value.minutes),
      note: form.value.note.trim() || null
    }

    if (isEditMode.value && entryId.value) {
      await window.api.timeTracking.update(entryId.value, payload)
      showSuccess('Zeiteintrag aktualisiert.')
    } else {
      await window.api.timeTracking.create(payload)
      showSuccess('Zeiteintrag erstellt.')
    }

    await router.push('/time-tracking')
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  } finally {
    saving.value = false
  }
}

const deleteEntry = async () => {
  if (!entryId.value) return

  const ok = await dialog.confirm({
    title: 'Zeiteintrag löschen',
    message: 'Diesen Zeiteintrag wirklich löschen?',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!ok) return

  deleting.value = true
  try {
    await window.api.timeTracking.softDelete(entryId.value)
    void refreshTrashCount()
    showInfo('Zeiteintrag gelöscht.')
    await router.push('/time-tracking')
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  } finally {
    deleting.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (isEditMode.value) {
      await loadEntry()
    }
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  } finally {
    loading.value = false
  }
  initialFormSnapshot = JSON.stringify(form.value)
})

onBeforeRouteLeave(async () => {
  if (!hasUnsavedChanges.value || saving.value || deleting.value) return true
  return await dialog.confirm({
    title: 'Ungespeicherte Änderungen',
    message: 'Du hast ungespeicherte Änderungen. Möchtest du die Seite wirklich verlassen?',
    confirmText: 'Verlassen',
    cancelText: 'Bleiben',
    variant: 'danger'
  })
})

useShortcut('save', () => void saveEntry())
useShortcut('back', () => void router.push('/time-tracking'))
</script>

<template>
  <PageShell
    :title="isEditMode ? 'Zeiteintrag bearbeiten' : 'Neuer Zeiteintrag'"
    back="/time-tracking"
    back-label="Zeiterfassung"
  >
    <template #actions>
      <Button
        v-if="isEditMode"
        variant="ghost"
        size="sm"
        :loading="deleting"
        class="text-negative hover:bg-negative-wash"
        @click="deleteEntry"
      >
        <PhTrash :size="14" class="mr-1" />
        Löschen
      </Button>
      <Button variant="signal" size="sm" :loading="saving" :disabled="!canSave" @click="saveEntry">
        <PhFloppyDisk :size="14" class="mr-1" />
        {{ isEditMode ? 'Speichern' : 'Eintrag erstellen' }}
      </Button>
    </template>
    <div class="mx-auto w-full max-w-measure space-y-6">
      <div v-if="loading" class="space-y-4">
        <div class="h-20 rounded-md bg-hover animate-pulse" />
        <div class="h-56 rounded-md bg-hover animate-pulse" />
      </div>

      <section v-else class="bg-surface border border-line-subtle rounded-md p-5 space-y-4">
        <h2 class="text-small font-semibold text-ink-3">Details</h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Datum" required>
            <DatePicker v-model="form.date" />
          </Field>

          <Field label="Projekt" required>
            <Select
              v-model="form.project_id"
              :options="projectOptions"
              placeholder="Projekt wählen"
            />
          </Field>

          <Field label="Minuten" required class="md:col-span-2">
            <Input
              v-model.number="form.minutes"
              type="number"
              min="1"
              step="1"
              placeholder="z.B. 90"
            />
          </Field>

          <Field label="Notiz" class="md:col-span-2">
            <Textarea v-model="form.note" rows="5" placeholder="Kurze Beschreibung deiner Arbeit" />
          </Field>
        </div>
      </section>
    </div>
  </PageShell>
</template>

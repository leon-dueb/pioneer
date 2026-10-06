<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { PhFloppyDisk, PhTrash } from '@phosphor-icons/vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { Project } from '../../../../shared/types'
import { activeYear } from '../../composables/useAppState'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import Button from '../../components/ui/button/Button.vue'
import CustomDatePicker from '../../components/ui/CustomDatePicker.vue'
import CustomSelect from '../../components/ui/CustomSelect.vue'
import type { SelectOption } from '../../components/ui/CustomSelect.vue'
import InputField from '../../components/ui/InputField.vue'
import Input from '../../components/ui/input/Input.vue'
import PageHeader from '../../components/PageHeader.vue'
import Textarea from '../../components/ui/Textarea.vue'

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
    return now.toISOString().slice(0, 10)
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
  projects.value = await window.api.settings.getActiveProjects()
  if (!isEditMode.value && projects.value.length > 0 && !form.value.project_id) {
    form.value.project_id = projects.value[0].id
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
</script>

<template>
  <div class="h-full flex flex-col overflow-y-auto">
    <div class="p-6 max-w-4xl mx-auto w-full space-y-6 pb-20">
      <PageHeader
        :title="isEditMode ? 'Zeiteintrag bearbeiten' : 'Neuer Zeiteintrag'"
        :show-back="true"
        back-label="Zeiterfassung"
        @back="router.push('/time-tracking')"
      >
        <template #actions>
          <Button
            v-if="isEditMode"
            variant="ghost"
            size="sm"
            :loading="deleting"
            class="text-danger hover:bg-danger-bg"
            @click="deleteEntry"
          >
            <PhTrash :size="14" class="mr-1" />
            Löschen
          </Button>
          <Button
            variant="primary"
            size="sm"
            :loading="saving"
            :disabled="!canSave"
            @click="saveEntry"
          >
            <PhFloppyDisk :size="14" class="mr-1" />
            {{ isEditMode ? 'Speichern' : 'Eintrag erstellen' }}
          </Button>
        </template>
      </PageHeader>

      <div v-if="loading" class="space-y-4">
        <div class="h-20 rounded-lg bg-bg-hover animate-pulse" />
        <div class="h-56 rounded-lg bg-bg-hover animate-pulse" />
      </div>

      <section v-else class="bg-bg-surface border border-border-subtle rounded-lg p-5 space-y-4">
        <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wide">Details</h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Datum *">
            <CustomDatePicker v-model="form.date" />
          </InputField>

          <InputField label="Projekt *">
            <CustomSelect
              v-model="form.project_id"
              :options="projectOptions"
              placeholder="Projekt wählen"
            />
          </InputField>

          <InputField label="Minuten *" class="md:col-span-2">
            <Input
              v-model.number="form.minutes"
              type="number"
              min="1"
              step="1"
              placeholder="z.B. 90"
            />
          </InputField>

          <InputField label="Notiz" class="md:col-span-2">
            <Textarea v-model="form.note" rows="5" placeholder="Kurze Beschreibung deiner Arbeit" />
          </InputField>
        </div>
      </section>
    </div>
  </div>
</template>

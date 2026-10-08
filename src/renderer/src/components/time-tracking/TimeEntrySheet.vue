<script setup lang="ts">
// Record or edit one time entry in a right-hand sheet. Saves itself; deleting is the view's job
// (soft delete with undo), so the sheet only asks for it.
import { computed, ref, watch } from 'vue'
import { PhTrash } from '@phosphor-icons/vue'
import Button from '../ui/Button.vue'
import DatePicker from '../ui/DatePicker.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Select, { type SelectOption } from '../ui/Select.vue'
import Sheet from '../ui/Sheet.vue'
import Textarea from '../ui/Textarea.vue'
import { useToast } from '../../composables/useToast'
import { formatDurationInput, parseDurationMinutes } from '../../lib/duration'
import type { Project, TimeEntry } from '../../../../shared/types'

const props = withDefaults(
  defineProps<{
    /** The entry to edit; null records a new one. */
    entry?: TimeEntry | null
    /** Every project, archived ones included, so an old entry keeps its project. */
    projects: Project[]
    /** For a new entry. */
    defaultDate: string
    defaultProjectId?: string | null
    /** The invoice a billed entry is on, e.g. "INV-2026-004". */
    invoiceNumber?: string | null
  }>(),
  { entry: null, defaultProjectId: null, invoiceNumber: null }
)

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  saved: [entry: TimeEntry]
  delete: [entry: TimeEntry]
}>()

const toast = useToast()
const date = ref('')
const projectId = ref<string | null>(null)
const duration = ref('')
const note = ref('')
const attempted = ref(false)
const saving = ref(false)

const isEdit = computed(() => props.entry !== null)
const billed = computed(() => props.entry?.billed_invoice_id != null)

// The fields as the sheet opened with them; closing changed fields asks first.
const baseline = ref<string | null>(null)
const snapshot = (): string =>
  JSON.stringify([date.value, projectId.value, duration.value, note.value])
const dirty = computed(() => baseline.value !== null && snapshot() !== baseline.value)

watch(open, (isOpen) => {
  if (!isOpen) return
  const entry = props.entry
  date.value = entry?.date ?? props.defaultDate
  projectId.value = entry ? entry.project_id : props.defaultProjectId
  duration.value = entry ? formatDurationInput(entry.minutes) : ''
  note.value = entry?.note ?? ''
  attempted.value = false
  baseline.value = snapshot()
})

const projectOptions = computed<SelectOption[]>(() =>
  props.projects
    .filter((project) => !project.is_archived || project.id === projectId.value)
    .map((project) => ({ value: project.id, label: project.name }))
)

const minutes = computed(() => parseDurationMinutes(duration.value))

const errors = computed(() => {
  if (!attempted.value) return {}
  return {
    date: date.value ? undefined : 'Wähle ein Datum.',
    project: projectId.value
      ? undefined
      : props.projects.length === 0
        ? 'Lege zuerst in den Einstellungen ein Projekt an.'
        : 'Wähle ein Projekt.',
    duration: minutes.value === null ? 'Gib die Dauer an, z. B. 1:30 oder 1.5.' : undefined
  }
})

function message(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
}

async function save(): Promise<void> {
  if (saving.value) return
  attempted.value = true
  if (!date.value || !projectId.value || minutes.value === null) return

  saving.value = true
  try {
    const payload = {
      date: date.value,
      project_id: projectId.value,
      minutes: minutes.value,
      note: note.value.trim() || null
    }
    const saved = props.entry
      ? await window.api.timeTracking.update(
          props.entry.id,
          // A billed entry is on an invoice: only its description stays editable.
          billed.value ? { note: payload.note } : payload
        )
      : await window.api.timeTracking.create(payload)
    toast.success(isEdit.value ? 'Zeiteintrag gespeichert.' : 'Zeit erfasst.')
    emit('saved', saved)
    open.value = false
  } catch (error) {
    toast.error(`Zeiteintrag konnte nicht gespeichert werden: ${message(error)}`)
  } finally {
    saving.value = false
  }
}

function requestDelete(): void {
  if (!props.entry) return
  emit('delete', props.entry)
  open.value = false
}
</script>

<template>
  <Sheet
    v-model:open="open"
    :dirty="dirty"
    :title="isEdit ? 'Zeiteintrag bearbeiten' : 'Zeit erfassen'"
  >
    <form id="time-entry-sheet-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
      <p v-if="billed" class="text-small text-ink-2">
        Verrechnet mit {{ invoiceNumber ?? 'einer Rechnung' }}. Datum, Projekt und Dauer stehen so
        auf der Rechnung; ändern kannst du nur die Beschreibung.
      </p>

      <div class="grid grid-cols-2 gap-3">
        <Field label="Datum" required :error="errors.date">
          <DatePicker v-model="date" :disabled="billed" />
        </Field>
        <Field
          label="Dauer"
          required
          :error="errors.duration"
          :help="billed ? undefined : 'z. B. 1:30, 1.5 oder 45 min'"
        >
          <Input
            v-model="duration"
            class="tabular"
            autocomplete="off"
            :disabled="billed"
            :data-autofocus="billed ? undefined : ''"
          />
        </Field>
      </div>

      <Field label="Projekt" required :error="errors.project">
        <Select
          v-model="projectId"
          :options="projectOptions"
          placeholder="Projekt wählen"
          :disabled="billed"
        />
      </Field>

      <Field
        label="Beschreibung"
        :help="billed ? undefined : 'Steht später in der Rechnungsposition.'"
      >
        <Textarea v-model="note" rows="4" :data-autofocus="billed ? '' : undefined" />
      </Field>
    </form>

    <template #footer>
      <Button v-if="entry" variant="ghost" :icon="PhTrash" class="mr-auto" @click="requestDelete">
        Löschen
      </Button>
      <Button variant="ghost" @click="open = false">Abbrechen</Button>
      <Button variant="signal" type="submit" form="time-entry-sheet-form" :loading="saving">
        {{ isEdit ? 'Speichern' : 'Zeit erfassen' }}
      </Button>
    </template>
  </Sheet>
</template>

<script setup lang="ts">
// The FAK rate is never pre-filled: without one, the year-end estimate stays "nicht verfügbar"
// instead of guessing, the same discipline the backend follows.
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useFeedback } from '../../composables/useFeedback'
import Button from '../ui/Button.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Switch from '../ui/Switch.vue'
import type { Settings } from '../../../../shared/types'
import { errorMessage } from '../../lib/error-message'

const props = defineProps<{ app: Settings['app'] }>()
const emit = defineEmits<{ (e: 'saved'): void }>()

const { showSuccess, showError } = useFeedback()

const enabled = ref(props.app.fak_enabled)
// The number input hands back '' while it is empty.
const rateInput = ref<number | string | null>(props.app.fak_rate_percent)
const saved = ref({ enabled: props.app.fak_enabled, rate: props.app.fak_rate_percent })
const saving = ref(false)

watch(
  () => props.app,
  (app) => {
    enabled.value = app.fak_enabled
    rateInput.value = app.fak_rate_percent
    saved.value = { enabled: app.fak_enabled, rate: app.fak_rate_percent }
  }
)

const rate = computed<number | null>(() =>
  rateInput.value === '' || rateInput.value === null ? null : Number(rateInput.value)
)

const rateError = computed(() => {
  if (!enabled.value || rate.value === null) return ''
  if (Number.isNaN(rate.value) || rate.value < 0 || rate.value > 20) {
    return 'Gib einen Satz zwischen 0 und 20 % ein.'
  }
  return ''
})

const dirty = computed(
  () => enabled.value !== saved.value.enabled || rate.value !== saved.value.rate
)

async function save(): Promise<boolean> {
  if (!dirty.value || saving.value) return true
  if (rateError.value) {
    showError(rateError.value)
    return false
  }
  saving.value = true
  try {
    await window.api.settings.setFakConfig({ enabled: enabled.value, ratePercent: rate.value })
    saved.value = { enabled: enabled.value, rate: rate.value }
    showSuccess('FAK-Einstellung gespeichert.')
    emit('saved')
    return true
  } catch (error) {
    showError(`Speichern fehlgeschlagen: ${errorMessage(error)}`)
    return false
  } finally {
    saving.value = false
  }
}

defineExpose({ dirty, save })
</script>

<template>
  <form class="space-y-6" @submit.prevent="save">
    <div class="space-y-4">
      <div>
        <h3 class="text-body font-semibold text-ink">FAK Thurgau</h3>
        <p class="mt-1 text-small text-ink-2">
          Die Familienausgleichskasse erhebt einen eigenen Beitrag auf der Rechnung der
          Ausgleichskasse, unabhängig von der AHV. Schalte ihn erst ein, wenn du den aktuellen Satz
          aus deiner Abrechnung kennst. Er wirkt nur auf die ungefähre Schätzung im Jahresabschluss,
          nie auf die Zahlen für das Formular 14.
        </p>
      </div>

      <label class="flex cursor-pointer items-center justify-between gap-4 select-none">
        <span>
          <span class="block text-body text-ink">FAK-Beitrag schätzen</span>
          <span class="mt-0.5 block text-small text-ink-2">
            Zeigt im Jahresabschluss eine zusätzliche, ungefähre Schätzung.
          </span>
        </span>
        <Switch v-model="enabled" aria-label="FAK-Beitrag schätzen" />
      </label>

      <Field
        v-if="enabled"
        label="Beitragssatz in % des Gewinns"
        :error="rateError"
        :help="rate === null ? 'Ohne Satz bleibt die Schätzung «nicht verfügbar».' : ''"
      >
        <div class="w-32">
          <Input
            v-model.number="rateInput"
            type="number"
            min="0"
            max="20"
            step="0.01"
            placeholder="z.B. 1.40"
            class="text-right tabular"
          />
        </div>
      </Field>
    </div>

    <p class="text-small text-ink-2">
      Vorlagen für wiederkehrende Rechnungen findest du unter
      <RouterLink to="/invoices/templates" class="text-ink underline underline-offset-2">
        Einnahmen › Vorlagen</RouterLink
      >.
    </p>

    <div class="flex justify-end border-t border-line-subtle pt-4">
      <Button type="submit" variant="signal" :disabled="!dirty" :loading="saving">
        Speichern
      </Button>
    </div>
  </form>
</template>

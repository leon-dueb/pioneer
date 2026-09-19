<script setup lang="ts">
// Task 11 (Pioneer refinement): the UI surface for Settings.app.fak_enabled /
// fak_rate_percent — the contract, `settings:setFakConfig` IPC handler and
// `estimateFakThurgau` service logic were already landed this session by
// the lead (see the Task 11 brief / progress ledger); this component is
// only the form. Loads its own value via `settings:get` (the whole Settings
// object) and saves narrowly via `settings:setFakConfig`, never touching
// unrelated Settings fields.
//
// Deliberately mirrors the backend's own discipline: it never fabricates a
// rate. Disabled or enabled-with-no-rate both mean the year-end report's
// secondaryEstimates.fak stays `{available: false, reason: ...}` — this
// form doesn't try to pre-fill a default percentage.
import { onMounted, ref } from 'vue'
import { useFeedback } from '../../composables/useFeedback'
import Button from '../ui/button/Button.vue'

const { showSuccess, showError } = useFeedback()

const enabled = ref(false)
const ratePercentInput = ref<number | null>(null)
const loading = ref(true)
const saving = ref(false)
const loadError = ref<string | null>(null)

async function load(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    const settings = await window.api.settings.get()
    enabled.value = settings.app.fak_enabled
    ratePercentInput.value = settings.app.fak_rate_percent
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  } finally {
    loading.value = false
  }
}

onMounted(load)

async function save(): Promise<void> {
  if (enabled.value && ratePercentInput.value !== null) {
    if (ratePercentInput.value < 0 || ratePercentInput.value > 20) {
      showError('Beitragssatz muss zwischen 0% und 20% liegen.')
      return
    }
  }
  saving.value = true
  try {
    await window.api.settings.setFakConfig({
      enabled: enabled.value,
      ratePercent: enabled.value ? ratePercentInput.value : ratePercentInput.value
    })
    showSuccess('FAK-Einstellung gespeichert.')
  } catch (error) {
    showError(`Speichern fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    saving.value = false
  }
}

async function toggleEnabled(next: boolean): Promise<void> {
  enabled.value = next
  await save()
}
</script>

<template>
  <div class="space-y-4">
    <p class="text-sm text-text-secondary">
      Die FAK Thurgau (Familienausgleichskasse) ist ein separater Beitrag auf der
      Ausgleichskasse-Rechnung, unabhängig von der AHV. Standardmässig deaktiviert — aktiviere sie
      erst, wenn du den aktuellen Satz von deiner Ausgleichskasse-Abrechnung kennst.
    </p>

    <div
      v-if="loadError"
      class="rounded-lg border border-danger/40 bg-danger-bg p-4 text-sm text-danger"
    >
      {{ loadError }}
    </div>

    <div v-else-if="loading" class="h-16 rounded-lg bg-bg-hover animate-pulse" />

    <div v-else class="rounded-lg border border-border bg-bg p-4 space-y-4">
      <label class="flex items-center justify-between gap-4 cursor-pointer select-none">
        <span>
          <span class="text-sm font-medium text-text-primary">FAK-Beitrag berücksichtigen</span>
          <span class="block text-xs text-text-muted mt-0.5">
            Zeigt im Jahresabschluss eine sekundäre, ausdrücklich approximative Schätzung.
          </span>
        </span>
        <input
          type="checkbox"
          :checked="enabled"
          class="h-5 w-9 shrink-0 rounded-full border border-border bg-bg-hover accent-accent"
          aria-label="FAK-Beitrag berücksichtigen"
          @change="toggleEnabled(($event.target as HTMLInputElement).checked)"
        />
      </label>

      <div v-if="enabled" class="flex flex-col gap-1.5">
        <label class="text-sm font-medium text-text-primary" for="fak-rate-percent"
          >Beitragssatz (%)</label
        >
        <div class="flex items-center gap-2">
          <input
            id="fak-rate-percent"
            v-model.number="ratePercentInput"
            type="number"
            min="0"
            max="20"
            step="0.01"
            placeholder="z.B. 1.40"
            class="h-9 w-32 rounded-md px-3 py-2 text-sm bg-[var(--input-bg)] text-text-primary border border-[var(--input-border)] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 transition-colors font-mono tabular-nums"
          />
          <span class="text-sm text-text-muted">% des Gewinns (Formular 14)</span>
        </div>
        <p v-if="ratePercentInput === null" class="text-xs text-warning">
          Noch kein Satz hinterlegt — die Schätzung bleibt bis dahin "nicht verfügbar".
        </p>
      </div>

      <div class="flex justify-end">
        <Button variant="primary" size="sm" :disabled="saving" :loading="saving" @click="save">
          Speichern
        </Button>
      </div>
    </div>
  </div>
</template>

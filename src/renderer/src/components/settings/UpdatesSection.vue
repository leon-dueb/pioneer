<script setup lang="ts">
import { computed } from 'vue'
import { useUpdater } from '../../composables/useUpdater'
import { formatDateTime, type StatusVariant } from '../../lib/formatters'
import Button from '../ui/Button.vue'
import StatusPill from '../ui/StatusPill.vue'
import type { AppUpdateState } from '../../../../shared/types'

const { state, isChecking, isInstalling, checkForUpdates, installUpdate, openDownloadPage } =
  useUpdater()

const STATUS: Record<AppUpdateState['status'], { label: string; variant: StatusVariant }> = {
  disabled: { label: 'Deaktiviert', variant: 'neutral' },
  idle: { label: 'Bereit', variant: 'neutral' },
  checking: { label: 'Suche läuft', variant: 'neutral' },
  available: { label: 'Update verfügbar', variant: 'caution' },
  downloading: { label: 'Wird geladen', variant: 'neutral' },
  downloaded: { label: 'Bereit zum Neustart', variant: 'positive' },
  installing: { label: 'Wird installiert', variant: 'neutral' },
  'not-available': { label: 'Aktuell', variant: 'positive' },
  error: { label: 'Fehler', variant: 'negative' }
}

const status = computed(() => (state.value ? STATUS[state.value.status] : null))
const downloaded = computed(() => state.value?.status === 'downloaded')
// macOS: a new version is announced and installed by hand (see lib/updater.ts).
const manualAvailable = computed(
  () => state.value?.manualInstall === true && state.value.status === 'available'
)
const primaryWaiting = computed(() => downloaded.value || manualAvailable.value)
const progressPercent = computed(() => state.value?.progress?.percent ?? 0)

const facts = computed(() => [
  { label: 'Aktuelle Version', value: state.value?.currentVersion || '—' },
  { label: 'Neueste Version', value: state.value?.latestVersion || '—' },
  { label: 'Release', value: state.value?.releaseName || '—' },
  {
    label: 'Zuletzt geprüft',
    value: state.value?.lastCheckedAt ? formatDateTime(state.value.lastCheckedAt) : 'Noch nie'
  }
])
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between gap-4">
      <h3 class="text-body font-semibold text-ink">App-Version</h3>
      <StatusPill v-if="status" :variant="status.variant">{{ status.label }}</StatusPill>
    </div>

    <dl class="divide-y divide-line-subtle border-t border-line-subtle">
      <div
        v-for="fact in facts"
        :key="fact.label"
        class="flex h-row items-center justify-between gap-4"
      >
        <dt class="text-small text-ink-2">{{ fact.label }}</dt>
        <dd class="text-body text-ink tabular">{{ fact.value }}</dd>
      </div>
    </dl>

    <div v-if="state?.status === 'downloading' && state.progress" class="space-y-2">
      <div class="flex items-center justify-between text-small text-ink-2">
        <span>Lädt im Hintergrund herunter</span>
        <span class="tabular">{{ Math.round(progressPercent) }} %</span>
      </div>
      <div
        class="h-1 overflow-hidden rounded-full bg-hover"
        role="progressbar"
        :aria-valuenow="Math.round(progressPercent)"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div
          class="h-full rounded-full bg-ink transition-[width] duration-travel ease-travel"
          :style="{ width: `${Math.max(4, progressPercent)}%` }"
        />
      </div>
    </div>

    <p v-if="downloaded" class="text-small text-ink-2">
      Die neue Version ist geladen. Starte neu, um sie zu installieren.
    </p>

    <p v-if="manualAvailable" class="text-small text-ink-2">
      Lade die neue Version herunter und ziehe Pioneer in den Programme-Ordner. Deine Buchhaltung
      bleibt, wo sie ist.
    </p>

    <div v-if="state?.error" class="rounded-md border border-line bg-surface p-4">
      <p class="text-small font-semibold text-negative">Update fehlgeschlagen</p>
      <p class="mt-1 text-small break-all text-ink-2">{{ state.error }}</p>
    </div>

    <!-- Once an update is waiting, installing it becomes the one primary action. -->
    <div class="flex justify-end gap-2 border-t border-line-subtle pt-4">
      <Button
        :variant="primaryWaiting ? 'default' : 'signal'"
        :disabled="isChecking || isInstalling"
        :loading="isChecking"
        @click="checkForUpdates"
      >
        Nach Updates suchen
      </Button>
      <Button
        v-if="downloaded"
        variant="signal"
        :disabled="isInstalling"
        :loading="isInstalling"
        @click="installUpdate"
      >
        Neu starten und installieren
      </Button>
      <Button v-if="manualAvailable" variant="signal" @click="openDownloadPage">
        Herunterladen
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import Modal from './ui/Modal.vue'
import Button from './ui/button/Button.vue'
import type { AppBootstrapState } from '../composables/useAppBootstrap'

const props = defineProps<{
  open: boolean
  state: AppBootstrapState
  busy: boolean
  errorMessage: string | null
  reason: string | null
  folderPath: string | null
}>()

const emit = defineEmits<{
  (e: 'retry'): void
  (e: 'select-folder'): void
}>()

const reasonText: Record<string, string> = {
  'no-folder': 'Kein Buchhaltungsordner wurde konfiguriert.',
  'folder-not-accessible': 'Der konfigurierte Ordner ist nicht lesbar oder beschreibbar.',
  'stores-not-initialized': 'Die lokalen Einstellungen konnten nicht initialisiert werden.',
  'settings-unreadable': 'Die Einstellungen konnten nicht gelesen werden.'
}
</script>

<template>
  <Modal :open="open" size="sm" title="App wird initialisiert" @close="() => {}">
    <template #body>
      <div class="space-y-4">
        <div v-if="state === 'loading' || state === 'initializing'" class="space-y-2">
          <p class="text-sm text-text-secondary">
            {{
              state === 'loading'
                ? 'Systemprüfung läuft...'
                : 'Einstellungen und Daten werden geladen...'
            }}
          </p>
        </div>

        <div v-else-if="state === 'needs-folder'" class="space-y-3">
          <p class="text-sm text-text-secondary">
            {{
              reason
                ? reasonText[reason] || reason
                : 'Ein gültiger Buchhaltungsordner wird benötigt.'
            }}
          </p>
          <p v-if="folderPath" class="text-xs text-text-muted break-all">
            Aktueller Pfad: {{ folderPath }}
          </p>
          <p v-if="errorMessage" class="text-xs text-text-muted break-all">
            Detail: {{ errorMessage }}
          </p>
        </div>

        <div v-else-if="state === 'error'" class="space-y-3">
          <p class="text-sm text-danger">Initialisierung fehlgeschlagen.</p>
          <p v-if="errorMessage" class="text-xs text-text-muted break-all">{{ errorMessage }}</p>
        </div>
      </div>
    </template>

    <template #footer>
      <Button v-if="state === 'error'" variant="secondary" :disabled="busy" @click="emit('retry')">
        Erneut versuchen
      </Button>
      <Button
        v-if="state === 'needs-folder' || state === 'error'"
        :loading="busy"
        :disabled="busy"
        @click="emit('select-folder')"
      >
        Ordner auswählen
      </Button>
    </template>
  </Modal>
</template>

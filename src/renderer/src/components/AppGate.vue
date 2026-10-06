<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import Dialog from './ui/Dialog.vue'
import Button from './ui/Button.vue'
import Logo from './ui/Logo.vue'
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
  'no-folder':
    'Wähle den Ordner, in dem Pioneer deine Buchhaltung ablegt. Alles bleibt lokal auf deinem Rechner.',
  'folder-not-accessible':
    'Pioneer kann diesen Ordner nicht lesen oder nicht darin schreiben. Prüfe die Berechtigungen oder wähle einen anderen Ordner.',
  'stores-not-initialized':
    'Die Einstellungen in diesem Ordner liessen sich nicht anlegen. Wähle den Ordner erneut oder einen anderen.',
  'settings-unreadable':
    'Die Einstellungen in diesem Ordner sind nicht lesbar. Wähle den Ordner erneut oder einen anderen.'
}

// The dialog opens while Pioneer is still starting, before there is a button to focus, so the
// main action takes focus once it appears.
const primaryAction = ref<InstanceType<typeof Button> | null>(null)
watch(
  () => props.state,
  async () => {
    await nextTick()
    ;(primaryAction.value?.$el as HTMLElement | undefined)?.focus()
  }
)

const isStarting = computed(() => props.state === 'loading' || props.state === 'initializing')

const title = computed(() => {
  if (props.state === 'needs-folder') return 'Buchhaltungsordner wählen'
  if (props.state === 'error') return 'Pioneer konnte nicht starten'
  return 'Pioneer startet'
})

const message = computed(() => {
  switch (props.state) {
    case 'loading':
      return 'Systemprüfung läuft…'
    case 'initializing':
      return 'Deine Einstellungen und Daten werden geladen…'
    case 'needs-folder':
      return (
        (props.reason && reasonText[props.reason]) ||
        'Pioneer braucht einen Buchhaltungsordner, um zu starten.'
      )
    case 'error':
      return 'Versuche es erneut. Hilft das nicht, wähle deinen Buchhaltungsordner neu.'
    default:
      return ''
  }
})

// For a known reason the main process sends the same text again, so only an error or an
// unknown reason gets a detail line.
const detail = computed(() => {
  if (props.state === 'error') return props.errorMessage
  if (props.state === 'needs-folder' && props.reason && !reasonText[props.reason]) {
    return props.errorMessage ?? props.reason
  }
  return null
})
</script>

<template>
  <Dialog :open="open" :dismissible="false">
    <template #title>
      <span class="mb-6 block" aria-hidden="true">
        <Logo :size="28" wordmark />
      </span>
      <span class="block text-title font-semibold text-ink">{{ title }}</span>
    </template>

    <template #body>
      <div class="flex flex-col gap-4">
        <p class="text-body text-ink-2" :aria-live="isStarting ? 'polite' : undefined">
          {{ message }}
        </p>

        <div v-if="folderPath && !isStarting" class="flex flex-col gap-1">
          <p class="text-label text-ink-3">Aktueller Ordner</p>
          <p class="font-mono text-small break-all text-ink-2">{{ folderPath }}</p>
        </div>

        <p v-if="detail && !isStarting" class="text-small break-words text-ink-3">
          {{ detail }}
        </p>
      </div>
    </template>

    <template v-if="!isStarting" #footer>
      <template v-if="state === 'error'">
        <Button :disabled="busy" @click="emit('select-folder')">Ordner auswählen</Button>
        <Button
          variant="signal"
          ref="primaryAction"
          :loading="busy"
          :disabled="busy"
          @click="emit('retry')"
        >
          Erneut versuchen
        </Button>
      </template>
      <Button
        v-else-if="state === 'needs-folder'"
        variant="signal"
        ref="primaryAction"
        :loading="busy"
        :disabled="busy"
        @click="emit('select-folder')"
      >
        Ordner auswählen
      </Button>
    </template>
  </Dialog>
</template>

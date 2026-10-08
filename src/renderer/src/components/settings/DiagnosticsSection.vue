<script setup lang="ts">
// Collapsed by default: most visits to the App section don't need it.
import { computed, onMounted, ref } from 'vue'
import Collapsible from '../ui/Collapsible.vue'
import StatusPill from '../ui/StatusPill.vue'
import { errorMessage } from '../../lib/error-message'

type AppHealth = Awaited<ReturnType<typeof window.api.settings.getAppHealth>>

const appHealth = ref<AppHealth | null>(null)
const loadError = ref<string | null>(null)

async function load(): Promise<void> {
  loadError.value = null
  try {
    appHealth.value = await window.api.settings.getAppHealth()
  } catch (error) {
    loadError.value = errorMessage(error)
  }
}

onMounted(load)

const backupCount = computed(() => appHealth.value?.backupCount ?? 0)
</script>

<template>
  <Collapsible title="Diagnose" subtitle="Datenbank- und Backup-Status." :default-open="false">
    <p v-if="loadError" class="text-small text-negative">Status nicht lesbar: {{ loadError }}</p>
    <dl v-else-if="appHealth" class="divide-y divide-line-subtle">
      <div class="flex h-row items-center justify-between gap-4">
        <dt class="text-small text-ink-2">Datenbank</dt>
        <dd>
          <StatusPill :variant="appHealth.dbConnected ? 'positive' : 'negative'">
            {{ appHealth.dbConnected ? 'Verbunden' : 'Getrennt' }}
          </StatusPill>
        </dd>
      </div>
      <div class="flex h-row items-center justify-between gap-4">
        <dt class="text-small text-ink-2">Letztes Backup</dt>
        <dd>
          <span v-if="appHealth.lastBackupDate" class="text-body text-ink tabular">
            {{ appHealth.lastBackupDate }}
          </span>
          <StatusPill v-else variant="caution">Noch kein Backup</StatusPill>
        </dd>
      </div>
      <div v-if="backupCount > 0" class="flex h-row items-center justify-between gap-4">
        <dt class="text-small text-ink-2">Backups</dt>
        <dd class="text-body text-ink tabular">{{ backupCount }}</dd>
      </div>
    </dl>
  </Collapsible>
</template>

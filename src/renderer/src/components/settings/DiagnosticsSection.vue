<script setup lang="ts">
// Task 11 (Pioneer refinement): System-status readout, moved out of
// Settings.vue's always-visible "App" tab body into its own collapsible
// section (per the plan's "diagnostics under a collapsible/expander
// section") so the tab isn't dominated by information most visits don't
// need. Same data, same window.api.settings.getAppHealth() call — this
// component owns its own loading, so Settings.vue just mounts it.
import { onMounted, ref } from 'vue'
import { PhCloudArrowUp, PhDatabase, PhWarning } from '@phosphor-icons/vue'
import Collapsible from '../ui/Collapsible.vue'
import Icon from '../ui/Icon.vue'

type AppHealth = {
  folder: string | null
  dbConnected: boolean
  status: 'connected' | 'disconnected'
  lastCheckTime: string
  lastBackupDate?: string | null
  backupCount?: number
}

const appHealth = ref<AppHealth | null>(null)
const loadError = ref<string | null>(null)

async function load(): Promise<void> {
  loadError.value = null
  try {
    appHealth.value = await window.api.settings.getAppHealth()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  }
}

onMounted(load)

defineExpose({ load })
</script>

<template>
  <Collapsible title="Diagnose" subtitle="Datenbank- und Backup-Status." :default-open="false">
    <div v-if="loadError" class="text-small text-negative">{{ loadError }}</div>
    <div v-else class="grid grid-cols-2 gap-3">
      <div
        class="flex items-start gap-2.5 p-3 rounded-md border bg-canvas"
        :class="appHealth?.dbConnected ? 'border-line' : 'border-negative/40'"
      >
        <Icon :icon="PhDatabase" :size="16" class="text-ink-3 mt-0.5 shrink-0" />
        <div>
          <p class="text-label text-ink-2 mb-0.5">Datenbank</p>
          <p
            class="text-small font-semibold"
            :class="appHealth?.dbConnected ? 'text-positive' : 'text-negative'"
          >
            {{ appHealth?.dbConnected ? 'Verbunden' : 'Getrennt' }}
          </p>
        </div>
      </div>
      <div
        class="flex items-start gap-2.5 p-3 rounded-md border bg-canvas"
        :class="
          appHealth && (appHealth.backupCount ?? 1) === 0 ? 'border-caution/40' : 'border-line'
        "
      >
        <Icon
          :icon="appHealth && (appHealth.backupCount ?? 1) === 0 ? PhWarning : PhCloudArrowUp"
          :size="16"
          :class="
            appHealth && (appHealth.backupCount ?? 1) === 0
              ? 'text-caution mt-0.5 shrink-0'
              : 'text-ink-3 mt-0.5 shrink-0'
          "
        />
        <div>
          <p class="text-label text-ink-2 mb-0.5">Letztes Backup</p>
          <p
            class="text-small font-semibold"
            :class="appHealth?.lastBackupDate ? 'text-ink' : 'text-caution'"
          >
            {{ appHealth?.lastBackupDate || (appHealth ? 'Kein Backup' : '—') }}
          </p>
          <p v-if="appHealth?.backupCount" class="text-label text-ink-3 mt-0.5">
            {{ appHealth.backupCount }} Backup{{ appHealth.backupCount !== 1 ? 's' : '' }}
          </p>
        </div>
      </div>
    </div>
  </Collapsible>
</template>

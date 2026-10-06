<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import Button from '../ui/Button.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import StatusPill from '../ui/StatusPill.vue'

const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()

const keyInput = ref('')
const configured = ref<boolean | null>(null)
const saving = ref(false)
const testing = ref(false)
const removing = ref(false)
const busy = computed(() => saving.value || testing.value || removing.value)

const dirty = computed(() => keyInput.value.trim() !== '')

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

async function refreshStatus(): Promise<void> {
  configured.value = (await window.api.settings.getGeminiKeyStatus()).configured
}

onMounted(() => {
  refreshStatus().catch((error) => showError(`Status nicht lesbar: ${message(error)}`))
})

async function save(): Promise<boolean> {
  if (!dirty.value || busy.value) return true
  saving.value = true
  try {
    // The main process tests the key before it stores it.
    await window.api.settings.setGeminiKey(keyInput.value)
    keyInput.value = ''
    await refreshStatus()
    showSuccess('API-Schlüssel gespeichert.')
    return true
  } catch (error) {
    showError(`Speichern fehlgeschlagen: ${message(error)}`)
    return false
  } finally {
    saving.value = false
  }
}

async function test(): Promise<void> {
  testing.value = true
  try {
    await window.api.settings.testGeminiKey(keyInput.value)
    showSuccess('Der Schlüssel funktioniert.')
  } catch (error) {
    showError(`Test fehlgeschlagen: ${message(error)}`)
  } finally {
    testing.value = false
  }
}

async function remove(): Promise<void> {
  const ok = await dialog.confirm({
    title: 'API-Schlüssel entfernen?',
    message:
      'Belege werden danach ohne automatische Erkennung erfasst, bis du einen neuen hinterlegst.',
    confirmText: 'Entfernen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!ok) return
  removing.value = true
  try {
    await window.api.settings.deleteGeminiKey()
    await refreshStatus()
    showInfo('API-Schlüssel entfernt.')
  } catch (error) {
    showError(`Entfernen fehlgeschlagen: ${message(error)}`)
  } finally {
    removing.value = false
  }
}

defineExpose({ dirty, save })
</script>

<template>
  <form class="space-y-6" @submit.prevent="save">
    <div class="space-y-4">
      <div class="flex items-start justify-between gap-4">
        <div>
          <h3 class="text-body font-semibold text-ink">Gemini API-Schlüssel</h3>
          <p class="mt-1 text-small text-ink-2">
            Pioneer liest damit Betrag, Datum und Lieferant aus Belegen (Gemini 2.5 Flash). Der
            Schlüssel wird verschlüsselt auf diesem Gerät gespeichert.
          </p>
        </div>
        <StatusPill v-if="configured !== null" :variant="configured ? 'positive' : 'neutral'">
          {{ configured ? 'Hinterlegt' : 'Nicht hinterlegt' }}
        </StatusPill>
      </div>

      <Field
        :label="configured ? 'Neuer Schlüssel' : 'Schlüssel'"
        :help="configured ? 'Ersetzt den hinterlegten Schlüssel.' : ''"
      >
        <Input v-model="keyInput" type="password" autocomplete="off" placeholder="AIza…" />
      </Field>

      <div class="flex gap-2">
        <Button :disabled="!dirty || busy" :loading="testing" @click="test">
          Schlüssel testen
        </Button>
        <Button
          v-if="configured"
          variant="danger"
          :disabled="busy"
          :loading="removing"
          @click="remove"
        >
          Schlüssel entfernen
        </Button>
      </div>
    </div>

    <div class="flex justify-end border-t border-line-subtle pt-4">
      <Button type="submit" variant="signal" :disabled="!dirty || busy" :loading="saving">
        Speichern
      </Button>
    </div>
  </form>
</template>

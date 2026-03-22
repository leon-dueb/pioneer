<script setup lang="ts">
import { ref, onMounted, toRaw, computed } from 'vue'
import {
  PhCheckCircle,
  PhXCircle,
  PhCircle,
  PhFolder,
  PhPlus,
  PhDatabase,
  PhCloudArrowUp,
  PhWarning,
  PhBuildings,
  PhKey,
  PhBank,
  PhHardDrives,
} from '@phosphor-icons/vue'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import { useTheme } from '../composables/useTheme'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import PageHeader from '../components/PageHeader.vue'
import Button from '../components/ui/button/Button.vue'
import Input from '../components/ui/input/Input.vue'
import InputField from '../components/ui/InputField.vue'
import Select from '../components/ui/Select.vue'
import EditableListItem from '../components/ui/EditableListItem.vue'
import Icon from '../components/ui/Icon.vue'
import ThemeToggle from '../components/ui/ThemeToggle.vue'
import type { Settings } from '../../../shared/types'

type Tab = 'company' | 'accounts' | 'api' | 'app'

const activeTab = ref<Tab>('company')
const settings = ref<Settings | null>(null)
const folderPath = ref<string>('')
const loadError = ref<string | null>(null)
const isSaving = ref(false)
const geminiKeyInput = ref('')
const geminiConfigured = ref(false)
const geminiStatusMessage = ref('')
const isGeminiBusy = ref(false)
const appHealth = ref<{
  folder: string | null
  dbConnected: boolean
  status: 'connected' | 'disconnected'
  lastCheckTime: string
  lastBackupDate?: string | null
  backupCount?: number
} | null>(null)
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()
const { isDark } = useTheme()

const availableYears = computed(() => {
  const current = new Date().getFullYear()
  return [current - 2, current - 1, current, current + 1, current + 2]
})

const tabs: { id: Tab; label: string; icon: any }[] = [
  { id: 'company',  label: 'Firma',        icon: PhBuildings },
  { id: 'accounts', label: 'Konten',        icon: PhBank },
  { id: 'api',      label: 'API & OCR',     icon: PhKey },
  { id: 'app',      label: 'App',           icon: PhHardDrives },
]

const getSettingsApi = () => {
  if (!window.api?.settings) throw new Error('Bridge API nicht verfügbar.')
  return window.api.settings
}

const loadSettingsData = async () => {
  loadError.value = null
  const api = getSettingsApi()
  folderPath.value = (await api.getFolder()) || 'Kein Ordner ausgewählt'
  const [loadedSettings, health] = await Promise.all([api.get(), api.getAppHealth()])
  settings.value = loadedSettings
  appHealth.value = health
  await refreshGeminiStatus()
}

onMounted(async () => {
  try { await loadSettingsData() }
  catch (error) { loadError.value = error instanceof Error ? error.message : String(error) }
})

const refreshGeminiStatus = async () => {
  const status = await window.api.settings.getGeminiKeyStatus()
  geminiConfigured.value = status.configured
  geminiStatusMessage.value = status.configured ? 'Gemini API Key ist hinterlegt.' : 'Kein Gemini API Key hinterlegt.'
}

const saveGeminiKey = async () => {
  if (!geminiKeyInput.value.trim()) { geminiStatusMessage.value = 'Bitte einen API Key eingeben.'; return }
  isGeminiBusy.value = true
  try {
    await window.api.settings.setGeminiKey(geminiKeyInput.value)
    geminiKeyInput.value = ''
    await refreshGeminiStatus()
    geminiStatusMessage.value = 'Gemini API Key erfolgreich gespeichert.'
  } catch (error) {
    geminiStatusMessage.value = `Speichern fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
  } finally { isGeminiBusy.value = false }
}

const testGeminiKey = async () => {
  if (!geminiKeyInput.value.trim()) { geminiStatusMessage.value = 'Bitte API Key eingeben.'; return }
  isGeminiBusy.value = true
  try {
    await window.api.settings.testGeminiKey(geminiKeyInput.value)
    geminiStatusMessage.value = 'API Key Test erfolgreich.'
  } catch (error) {
    geminiStatusMessage.value = `Test fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
  } finally { isGeminiBusy.value = false }
}

const removeGeminiKey = async () => {
  const ok = await dialog.confirm({ title: 'Gemini API Key entfernen', message: 'API Key wirklich entfernen?', confirmText: 'Entfernen', cancelText: 'Abbrechen', variant: 'danger' })
  if (!ok) return
  isGeminiBusy.value = true
  try {
    await window.api.settings.deleteGeminiKey()
    await refreshGeminiStatus()
    showInfo('Gemini API Key wurde entfernt.')
  } catch (error) {
    showError(`Löschen fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  } finally { isGeminiBusy.value = false }
}

const saveCompanyInfo = async () => {
  if (!settings.value) return
  isSaving.value = true
  await window.api.settings.setCompany(structuredClone(toRaw(settings.value.company)))
  isSaving.value = false
  showSuccess('Firmendaten gespeichert.')
}

const addAccount = () => {
  if (!settings.value) return
  settings.value.accounts.push({ name: 'Neues Konto', type: 'business', is_default: false })
  saveAccounts()
}

const removeAccount = (index: number) => {
  if (!settings.value || settings.value.accounts[index].is_default) return
  settings.value.accounts.splice(index, 1)
  saveAccounts()
}

const setDefaultAccount = (index: number) => {
  if (!settings.value) return
  settings.value.accounts.forEach((acc, i) => { acc.is_default = i === index })
  saveAccounts()
}

const saveAccounts = async () => {
  if (!settings.value) return
  await window.api.settings.setAccounts(structuredClone(toRaw(settings.value.accounts)))
}

const handleYearChange = async (year: string) => {
  await updateActiveYear(parseInt(year))
}

const resetFolder = async () => {
  const ok = await dialog.confirm({ title: 'Buchhaltungsordner ändern', message: 'Bist du sicher, dass du den Ordner ändern möchtest?', confirmText: 'Ordner ändern', cancelText: 'Abbrechen', variant: 'danger' })
  if (!ok) return
  try {
    const result = await getSettingsApi().resetFolder()
    if (!result.changed) {
      if (!result.canceled) showError(`Ordnerwechsel fehlgeschlagen: ${result.error}`)
      return
    }
    showSuccess('Ordnerwechsel erfolgreich. App wird neu geladen.')
    window.location.reload()
  } catch (error) {
    showError(`Ordnerwechsel fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  }
}
</script>

<template>
  <div class="h-full overflow-y-auto">
    <div class="p-8 max-w-3xl mx-auto space-y-6 pb-20">
      <PageHeader title="Einstellungen" subtitle="App-Konfiguration, Firmendaten, Konten und Integrationen." />

      <!-- Load error -->
      <div v-if="loadError" class="rounded-lg border border-danger/40 bg-danger-bg p-5">
        <h2 class="text-sm font-semibold text-danger mb-1">Einstellungen konnten nicht geladen werden</h2>
        <p class="text-xs text-danger/70 mb-4 break-all">{{ loadError }}</p>
        <div class="flex gap-2">
          <Button variant="secondary" size="sm" @click="loadSettingsData">Erneut laden</Button>
          <Button variant="danger" size="sm" @click="resetFolder">Ordner zurücksetzen</Button>
        </div>
      </div>

      <!-- Tabs -->
      <div class="flex items-center border-b border-border">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          @click="activeTab = tab.id"
          class="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px"
          :class="
            activeTab === tab.id
              ? 'border-accent text-accent'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          "
        >
          <component :is="tab.icon" :size="14" />
          {{ tab.label }}
        </button>
      </div>

      <template v-if="settings">

        <!-- ── Firma tab ─────────────────────────────────────────────── -->
        <div v-if="activeTab === 'company'" class="space-y-5">
          <p class="text-sm text-text-secondary">Diese Daten erscheinen auf Rechnungen und im Jahresabschluss.</p>

          <div class="grid grid-cols-2 gap-4">
            <div class="col-span-2">
              <InputField label="Firmenname">
                <Input v-model="settings.company.name" placeholder="Pioneer AG" />
              </InputField>
            </div>
            <InputField label="Strasse">
              <Input v-model="settings.company.street" placeholder="Musterstrasse" />
            </InputField>
            <InputField label="Hausnummer">
              <Input v-model="settings.company.street_number" placeholder="12a" />
            </InputField>
            <InputField label="PLZ">
              <Input v-model="settings.company.zip" placeholder="8000" />
            </InputField>
            <InputField label="Ort">
              <Input v-model="settings.company.city" placeholder="Zürich" />
            </InputField>
            <InputField label="E-Mail">
              <Input v-model="settings.company.email" type="email" placeholder="info@example.com" />
            </InputField>
            <InputField label="Telefon">
              <Input v-model="settings.company.phone" placeholder="+41 79 123 45 67" />
            </InputField>
            <div class="col-span-2">
              <InputField label="IBAN">
                <Input v-model="settings.company.iban" placeholder="CH93 0000 0000 0000 0000 0" class="font-mono tracking-widest" />
              </InputField>
            </div>
          </div>

          <div class="flex justify-end pt-2">
            <Button variant="primary" @click="saveCompanyInfo" :disabled="isSaving" :loading="isSaving">
              Speichern
            </Button>
          </div>
        </div>

        <!-- ── Konten tab ─────────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'accounts'" class="space-y-4">
          <div class="flex items-center justify-between">
            <p class="text-sm text-text-secondary">Definiere deine Geschäfts- und Privatkonten.</p>
            <Button variant="secondary" size="sm" @click="addAccount">
              <Icon :icon="PhPlus" :size="15" />
              Konto hinzufügen
            </Button>
          </div>

          <div class="space-y-2">
            <EditableListItem
              v-for="(account, index) in settings.accounts"
              :key="index"
              v-model="account.name"
              placeholder="Kontoname"
              :can-remove="!account.is_default"
              remove-label="Konto entfernen"
              @save="saveAccounts"
              @remove="removeAccount(index)"
            >
              <template #actions>
                <button
                  type="button"
                  @click="setDefaultAccount(index)"
                  class="text-text-muted hover:text-text-primary transition-colors focus:outline-none flex-shrink-0"
                  :aria-label="account.is_default ? 'Standard-Konto' : 'Als Standard setzen'"
                >
                  <Icon
                    :icon="account.is_default ? PhCheckCircle : PhCircle"
                    :size="18"
                    :class="account.is_default ? 'text-success' : 'text-text-muted'"
                  />
                </button>
                <Select v-model="account.type" @change="saveAccounts" class="w-40">
                  <option value="business">Geschäftskonto</option>
                  <option value="private">Privatkonto</option>
                </Select>
              </template>
            </EditableListItem>
          </div>

          <p class="text-xs text-text-muted">Das grün markierte Konto ist als Standard vorausgewählt.</p>
        </div>

        <!-- ── API & OCR tab ─────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'api'" class="space-y-5">
          <div class="rounded-lg border border-border bg-bg-surface p-5 space-y-4">
            <div>
              <h3 class="text-sm font-semibold text-text-primary">Gemini API Key</h3>
              <p class="text-xs text-text-secondary mt-0.5">Für OCR-Beleganalyse (Gemini 2.5 Flash). Verschlüsselt gespeichert.</p>
            </div>

            <div class="flex items-center gap-2">
              <span
                class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border"
                :class="geminiConfigured ? 'bg-success-bg text-success border-success/30' : 'bg-bg-hover text-text-muted border-border'"
              >
                <Icon :icon="geminiConfigured ? PhCheckCircle : PhXCircle" :size="12" />
                {{ geminiConfigured ? 'Konfiguriert' : 'Nicht konfiguriert' }}
              </span>
            </div>

            <InputField label="Neuen Key eingeben">
              <Input v-model="geminiKeyInput" type="password" autocomplete="off" placeholder="AIza…" />
            </InputField>

            <div class="flex flex-wrap gap-2">
              <Button size="sm" :disabled="isGeminiBusy" :loading="isGeminiBusy" @click="saveGeminiKey">Speichern</Button>
              <Button variant="secondary" size="sm" :disabled="isGeminiBusy" @click="testGeminiKey">Testen</Button>
              <Button v-if="geminiConfigured" variant="danger" size="sm" :disabled="isGeminiBusy" @click="removeGeminiKey">Entfernen</Button>
            </div>

            <p v-if="geminiStatusMessage" class="text-xs text-text-secondary">{{ geminiStatusMessage }}</p>
          </div>
        </div>

        <!-- ── App tab ───────────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'app'" class="space-y-5">

          <!-- Status -->
          <div class="rounded-lg border border-border bg-bg-surface p-5 space-y-3">
            <h3 class="text-sm font-semibold text-text-primary">System-Status</h3>
            <div class="grid grid-cols-2 gap-3">
              <div class="flex items-start gap-2.5 p-3 rounded-lg border bg-bg"
                :class="appHealth?.dbConnected ? 'border-border' : 'border-danger/40'">
                <Icon :icon="PhDatabase" :size="16" class="text-text-muted mt-0.5 shrink-0" />
                <div>
                  <p class="text-xs text-text-secondary mb-0.5">Datenbank</p>
                  <p class="text-sm font-semibold" :class="appHealth?.dbConnected ? 'text-success' : 'text-danger'">
                    {{ appHealth?.dbConnected ? 'Verbunden' : 'Getrennt' }}
                  </p>
                </div>
              </div>
              <div class="flex items-start gap-2.5 p-3 rounded-lg border bg-bg"
                :class="appHealth && (appHealth.backupCount ?? 1) === 0 ? 'border-warning/40' : 'border-border'">
                <Icon
                  :icon="appHealth && (appHealth.backupCount ?? 1) === 0 ? PhWarning : PhCloudArrowUp"
                  :size="16"
                  :class="appHealth && (appHealth.backupCount ?? 1) === 0 ? 'text-warning mt-0.5 shrink-0' : 'text-text-muted mt-0.5 shrink-0'"
                />
                <div>
                  <p class="text-xs text-text-secondary mb-0.5">Letztes Backup</p>
                  <p class="text-sm font-semibold" :class="appHealth?.lastBackupDate ? 'text-text-primary' : 'text-warning'">
                    {{ appHealth?.lastBackupDate || (appHealth ? 'Kein Backup' : '—') }}
                  </p>
                  <p v-if="appHealth?.backupCount" class="text-xs text-text-muted mt-0.5">
                    {{ appHealth.backupCount }} Backup{{ appHealth.backupCount !== 1 ? 's' : '' }}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <!-- Active year + Theme -->
          <div class="rounded-lg border border-border bg-bg-surface p-5 space-y-4">
            <h3 class="text-sm font-semibold text-text-primary">Darstellung & Jahr</h3>
            <div class="flex items-end gap-6">
              <div class="w-40">
                <InputField label="Aktives Buchungsjahr">
                  <Select :model-value="String(activeYear)" @update:model-value="handleYearChange">
                    <option v-for="year in availableYears" :key="year" :value="String(year)">{{ year }}</option>
                  </Select>
                </InputField>
              </div>
              <div class="flex items-center gap-3 pb-0.5">
                <ThemeToggle />
                <span class="text-sm text-text-secondary">{{ isDark ? 'Dunkel' : 'Hell' }}</span>
              </div>
            </div>
          </div>

          <!-- Danger zone -->
          <div class="rounded-lg border border-danger/30 bg-bg-surface p-5 space-y-4">
            <h3 class="text-sm font-semibold text-danger">Gefahrenzone</h3>
            <div>
              <p class="text-xs font-medium text-text-secondary mb-1.5">Aktueller Speicherort</p>
              <div class="flex items-center gap-2 bg-bg p-2.5 rounded-lg border border-border">
                <Icon :icon="PhFolder" :size="14" class="text-text-muted shrink-0" />
                <code class="text-xs text-text-secondary truncate">{{ folderPath }}</code>
              </div>
            </div>
            <div class="flex items-start justify-between gap-4 pt-2 border-t border-border">
              <div>
                <p class="text-sm font-medium text-text-primary">Speicherort ändern</p>
                <p class="text-xs text-text-muted mt-0.5">Stelle sicher, dass der neue Ordner eine gültige accounting.db enthält.</p>
              </div>
              <Button variant="danger" size="sm" @click="resetFolder" class="shrink-0">Ordner ändern</Button>
            </div>
          </div>
        </div>

      </template>

      <!-- Loading skeleton -->
      <div v-if="!settings && !loadError" class="space-y-3 pt-2">
        <div class="h-4 w-1/2 rounded bg-bg-hover animate-pulse" />
        <div class="h-4 w-full rounded bg-bg-hover animate-pulse" />
        <div class="h-4 w-3/4 rounded bg-bg-hover animate-pulse" />
      </div>
    </div>
  </div>
</template>

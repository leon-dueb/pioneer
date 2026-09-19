<script setup lang="ts">
import { ref, onMounted, toRaw, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  PhCheckCircle,
  PhXCircle,
  PhFolder,
  PhBuildings,
  PhKey,
  PhHardDrives,
  PhAddressBook,
  PhCalculator,
  PhCloudArrowUp
} from '@phosphor-icons/vue'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import { useUpdater } from '../composables/useUpdater'
import PageHeader from '../components/PageHeader.vue'
import Button from '../components/ui/button/Button.vue'
import Input from '../components/ui/input/Input.vue'
import InputField from '../components/ui/InputField.vue'
import CustomSelect from '../components/ui/CustomSelect.vue'
import Icon from '../components/ui/Icon.vue'
import ThemeToggle from '../components/ui/ThemeToggle.vue'
import Tabs from '../components/ui/Tabs.vue'
import CategoriesSection from '../components/settings/CategoriesSection.vue'
import ProjectsSection from '../components/settings/ProjectsSection.vue'
import FakSection from '../components/settings/FakSection.vue'
import DiagnosticsSection from '../components/settings/DiagnosticsSection.vue'
import type { AppUpdateState, Settings } from '../../../shared/types'

type Tab = 'company' | 'stammdaten' | 'buchhaltung' | 'api' | 'app' | 'updates'

const route = useRoute()

const activeTab = ref<Tab>('company')
const stammdatenSubTab = ref<'categories' | 'projects'>('categories')
const settings = ref<Settings | null>(null)
const folderPath = ref<string>('')
const loadError = ref<string | null>(null)
const isSaving = ref(false)
const geminiKeyInput = ref('')
const geminiConfigured = ref(false)
const geminiStatusMessage = ref('')
const isGeminiBusy = ref(false)
const {
  state: updaterState,
  isChecking,
  isInstalling,
  checkForUpdates,
  installUpdate
} = useUpdater()
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()

const availableYears = computed(() => {
  const current = new Date().getFullYear()
  return [current - 2, current - 1, current, current + 1, current + 2]
})

const tabs: { id: Tab; label: string; icon: any }[] = [
  { id: 'company', label: 'Firma', icon: PhBuildings },
  { id: 'stammdaten', label: 'Stammdaten', icon: PhAddressBook },
  { id: 'buchhaltung', label: 'Buchhaltung', icon: PhCalculator },
  { id: 'api', label: 'API & OCR', icon: PhKey },
  { id: 'app', label: 'App', icon: PhHardDrives },
  { id: 'updates', label: 'Updates', icon: PhCloudArrowUp }
]

const TAB_IDS: Tab[] = ['company', 'stammdaten', 'buchhaltung', 'api', 'app', 'updates']
const isTab = (value: unknown): value is Tab => TAB_IDS.includes(value as Tab)

const updaterStatus = computed(() => {
  if (!updaterState.value) {
    return { label: 'Lädt...', className: 'bg-bg-hover text-text-muted border-border' }
  }

  const statusMap: Record<AppUpdateState['status'], { label: string; className: string }> = {
    disabled: { label: 'Deaktiviert', className: 'bg-bg-hover text-text-muted border-border' },
    idle: { label: 'Bereit', className: 'bg-bg-hover text-text-muted border-border' },
    checking: { label: 'Suche läuft', className: 'bg-accent/10 text-accent border-accent/20' },
    available: { label: 'Verfügbar', className: 'bg-warning-bg text-warning border-warning/30' },
    downloading: { label: 'Wird geladen', className: 'bg-accent/10 text-accent border-accent/20' },
    downloaded: {
      label: 'Bereit zum Neustart',
      className: 'bg-success-bg text-success border-success/30'
    },
    installing: {
      label: 'Wird installiert',
      className: 'bg-accent/10 text-accent border-accent/20'
    },
    'not-available': {
      label: 'Aktuell',
      className: 'bg-success-bg text-success border-success/30'
    },
    error: { label: 'Fehler', className: 'bg-danger-bg text-danger border-danger/30' }
  }

  return statusMap[updaterState.value.status]
})

const progressPercent = computed(() => updaterState.value?.progress?.percent ?? 0)

const formatTimestamp = (value: string | null): string => {
  if (!value) {
    return 'Noch nie'
  }

  return new Intl.DateTimeFormat('de-CH', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value))
}

watch(
  () => route.query.tab,
  (tab) => {
    const normalized = Array.isArray(tab) ? tab[0] : tab
    if (isTab(normalized)) {
      activeTab.value = normalized
    }
  },
  { immediate: true }
)

const getSettingsApi = () => {
  if (!window.api?.settings) throw new Error('Bridge API nicht verfügbar.')
  return window.api.settings
}

const loadSettingsData = async () => {
  loadError.value = null
  const api = getSettingsApi()
  folderPath.value = (await api.getFolder()) || 'Kein Ordner ausgewählt'
  settings.value = await api.get()
  await refreshGeminiStatus()
}

onMounted(async () => {
  try {
    await loadSettingsData()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  }
})

const refreshGeminiStatus = async () => {
  const status = await window.api.settings.getGeminiKeyStatus()
  geminiConfigured.value = status.configured
  geminiStatusMessage.value = status.configured
    ? 'Gemini API Key ist hinterlegt.'
    : 'Kein Gemini API Key hinterlegt.'
}

const saveGeminiKey = async () => {
  if (!geminiKeyInput.value.trim()) {
    geminiStatusMessage.value = 'Bitte einen API Key eingeben.'
    return
  }
  isGeminiBusy.value = true
  try {
    await window.api.settings.setGeminiKey(geminiKeyInput.value)
    geminiKeyInput.value = ''
    await refreshGeminiStatus()
    geminiStatusMessage.value = 'Gemini API Key erfolgreich gespeichert.'
  } catch (error) {
    geminiStatusMessage.value = `Speichern fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
  } finally {
    isGeminiBusy.value = false
  }
}

const testGeminiKey = async () => {
  if (!geminiKeyInput.value.trim()) {
    geminiStatusMessage.value = 'Bitte API Key eingeben.'
    return
  }
  isGeminiBusy.value = true
  try {
    await window.api.settings.testGeminiKey(geminiKeyInput.value)
    geminiStatusMessage.value = 'API Key Test erfolgreich.'
  } catch (error) {
    geminiStatusMessage.value = `Test fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
  } finally {
    isGeminiBusy.value = false
  }
}

const removeGeminiKey = async () => {
  const ok = await dialog.confirm({
    title: 'Gemini API Key entfernen',
    message: 'API Key wirklich entfernen?',
    confirmText: 'Entfernen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!ok) return
  isGeminiBusy.value = true
  try {
    await window.api.settings.deleteGeminiKey()
    await refreshGeminiStatus()
    showInfo('Gemini API Key wurde entfernt.')
  } catch (error) {
    showError(`Löschen fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    isGeminiBusy.value = false
  }
}

const saveCompanyInfo = async () => {
  if (!settings.value) return
  isSaving.value = true
  try {
    await window.api.settings.setCompany(structuredClone(toRaw(settings.value.company)))
    showSuccess('Firmendaten gespeichert.')
  } catch (error) {
    showError(`Speichern fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    isSaving.value = false
  }
}

const handleYearChange = async (year: string | number | null) => {
  if (year === null || year === '') return
  await updateActiveYear(typeof year === 'number' ? year : parseInt(year, 10))
}

const yearOptions = computed(() =>
  availableYears.value.map((year) => ({ value: year, label: String(year) }))
)

const resetFolder = async () => {
  const ok = await dialog.confirm({
    title: 'Buchhaltungsordner ändern',
    message: 'Bist du sicher, dass du den Ordner ändern möchtest?',
    confirmText: 'Ordner ändern',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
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
    showError(
      `Ordnerwechsel fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

const refreshUpdates = async () => {
  await checkForUpdates()
}

const restartAndInstallUpdate = async () => {
  await installUpdate()
}
</script>

<template>
  <div class="h-full overflow-y-auto">
    <div class="p-8 max-w-3xl mx-auto space-y-6 pb-20">
      <PageHeader
        title="Einstellungen"
        subtitle="App-Konfiguration, Firmendaten, Konten und Integrationen."
      />

      <!-- Load error -->
      <div v-if="loadError" class="rounded-lg border border-danger/40 bg-danger-bg p-5">
        <h2 class="text-sm font-semibold text-danger mb-1">
          Einstellungen konnten nicht geladen werden
        </h2>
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
          <p class="text-sm text-text-secondary">
            Diese Daten erscheinen auf Rechnungen und im Jahresabschluss.
          </p>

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
                <Input
                  v-model="settings.company.iban"
                  placeholder="CH93 0000 0000 0000 0000 0"
                  class="font-mono tracking-widest"
                />
              </InputField>
            </div>
          </div>

          <div class="flex justify-end pt-2">
            <Button
              variant="primary"
              @click="saveCompanyInfo"
              :disabled="isSaving"
              :loading="isSaving"
            >
              Speichern
            </Button>
          </div>
        </div>

        <!-- ── Stammdaten tab (categories + projects, moved from Organisation.vue) ──── -->
        <div v-else-if="activeTab === 'stammdaten'" class="space-y-5">
          <p class="text-sm text-text-secondary">
            Kategorien für Ausgaben (steuerlich relevant) und Projekte für die Auswertung.
            Archivierte Einträge bleiben auf bestehenden Buchungen sichtbar, stehen aber für neue
            Einträge nicht mehr zur Auswahl.
          </p>

          <Tabs
            :model-value="stammdatenSubTab"
            :tabs="[
              { id: 'categories', label: 'Kategorien' },
              { id: 'projects', label: 'Projekte' }
            ]"
            @update:model-value="stammdatenSubTab = $event as 'categories' | 'projects'"
          />

          <CategoriesSection v-if="stammdatenSubTab === 'categories'" />
          <ProjectsSection v-else />
        </div>

        <!-- ── Buchhaltung tab (FAK Thurgau config) ──────────────────── -->
        <div v-else-if="activeTab === 'buchhaltung'" class="space-y-5">
          <div>
            <h3 class="text-sm font-semibold text-text-primary">FAK Thurgau</h3>
            <p class="text-xs text-text-secondary mt-0.5">
              Wirkt sich nur auf die sekundäre, ausdrücklich approximative Schätzung im
              Jahresabschluss aus — nie auf die Formular-14-Zahlen selbst.
            </p>
          </div>
          <FakSection />

          <div class="rounded-lg border border-border bg-bg-surface p-4">
            <p class="text-sm text-text-primary font-medium">Rechnungsvorlagen</p>
            <p class="text-xs text-text-secondary mt-1">
              Vorlagen für wiederkehrende Rechnungen liegen unter
              <router-link to="/invoice-templates" class="text-accent hover:underline"
                >Rechnungsvorlagen</router-link
              >.
            </p>
          </div>
        </div>

        <!-- ── API & OCR tab ─────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'api'" class="space-y-5">
          <div class="rounded-lg border border-border bg-bg-surface p-5 space-y-4">
            <div>
              <h3 class="text-sm font-semibold text-text-primary">Gemini API Key</h3>
              <p class="text-xs text-text-secondary mt-0.5">
                Für OCR-Beleganalyse (Gemini 2.5 Flash). Verschlüsselt gespeichert.
              </p>
            </div>

            <div class="flex items-center gap-2">
              <span
                class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border"
                :class="
                  geminiConfigured
                    ? 'bg-success-bg text-success border-success/30'
                    : 'bg-bg-hover text-text-muted border-border'
                "
              >
                <Icon :icon="geminiConfigured ? PhCheckCircle : PhXCircle" :size="12" />
                {{ geminiConfigured ? 'Konfiguriert' : 'Nicht konfiguriert' }}
              </span>
            </div>

            <InputField label="Neuen Key eingeben">
              <Input
                v-model="geminiKeyInput"
                type="password"
                autocomplete="off"
                placeholder="AIza…"
              />
            </InputField>

            <div class="flex flex-wrap gap-2">
              <Button
                size="sm"
                :disabled="isGeminiBusy"
                :loading="isGeminiBusy"
                @click="saveGeminiKey"
                >Speichern</Button
              >
              <Button variant="secondary" size="sm" :disabled="isGeminiBusy" @click="testGeminiKey"
                >Testen</Button
              >
              <Button
                v-if="geminiConfigured"
                variant="danger"
                size="sm"
                :disabled="isGeminiBusy"
                @click="removeGeminiKey"
                >Entfernen</Button
              >
            </div>

            <p v-if="geminiStatusMessage" class="text-xs text-text-secondary">
              {{ geminiStatusMessage }}
            </p>
          </div>
        </div>

        <!-- ── Updates tab ──────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'updates'" class="space-y-5">
          <div class="rounded-lg border border-border bg-bg-surface p-5 space-y-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h3 class="text-sm font-semibold text-text-primary">App-Version</h3>
                <p class="text-xs text-text-secondary mt-0.5">
                  Updates laden im Hintergrund und werden beim nächsten Neustart installiert.
                </p>
              </div>

              <span
                class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border"
                :class="updaterStatus.className"
              >
                <Icon :icon="PhCheckCircle" :size="12" />
                {{ updaterStatus.label }}
              </span>
            </div>

            <div class="grid grid-cols-2 gap-3 text-sm">
              <div class="rounded-lg border border-border bg-bg p-3">
                <p class="text-xs text-text-secondary mb-1">Aktuelle Version</p>
                <p class="font-semibold text-text-primary">
                  {{ updaterState?.currentVersion || '—' }}
                </p>
              </div>
              <div class="rounded-lg border border-border bg-bg p-3">
                <p class="text-xs text-text-secondary mb-1">Letzte Prüfung</p>
                <p class="font-semibold text-text-primary">
                  {{ formatTimestamp(updaterState?.lastCheckedAt ?? null) }}
                </p>
              </div>
              <div class="rounded-lg border border-border bg-bg p-3">
                <p class="text-xs text-text-secondary mb-1">Neueste Version</p>
                <p class="font-semibold text-text-primary">
                  {{ updaterState?.latestVersion || '—' }}
                </p>
              </div>
              <div class="rounded-lg border border-border bg-bg p-3">
                <p class="text-xs text-text-secondary mb-1">Release-Name</p>
                <p class="font-semibold text-text-primary">
                  {{ updaterState?.releaseName || '—' }}
                </p>
              </div>
            </div>

            <div
              v-if="updaterState?.status === 'downloading' && updaterState.progress"
              class="space-y-2"
            >
              <div class="flex items-center justify-between text-xs text-text-secondary">
                <span>Lädt im Hintergrund herunter</span>
                <span>{{ Math.round(progressPercent) }}%</span>
              </div>
              <div class="h-2 rounded-full bg-bg-hover overflow-hidden">
                <div
                  class="h-full rounded-full bg-accent transition-all"
                  :style="{ width: `${Math.max(4, progressPercent)}%` }"
                />
              </div>
            </div>

            <div
              v-if="updaterState?.status === 'downloaded'"
              class="rounded-lg border border-success/30 bg-success-bg p-4"
            >
              <p class="text-sm font-semibold text-success">Update bereit</p>
              <p class="text-xs text-success/80 mt-1">
                Die neue Version wurde geladen. Du kannst jetzt neu starten und installieren.
              </p>
            </div>

            <div
              v-if="updaterState?.error"
              class="rounded-lg border border-danger/30 bg-danger-bg p-4"
            >
              <p class="text-sm font-semibold text-danger">Update-Fehler</p>
              <p class="text-xs text-danger/80 mt-1 break-all">{{ updaterState.error }}</p>
            </div>

            <div class="flex flex-wrap gap-2 pt-1">
              <Button
                variant="primary"
                size="sm"
                :disabled="isChecking || isInstalling"
                :loading="isChecking"
                @click="refreshUpdates"
              >
                Jetzt prüfen
              </Button>
              <Button
                v-if="updaterState?.status === 'downloaded'"
                variant="secondary"
                size="sm"
                :disabled="isInstalling"
                :loading="isInstalling"
                @click="restartAndInstallUpdate"
              >
                Neu starten und installieren
              </Button>
            </div>

            <p class="text-xs text-text-muted">Status: {{ updaterState?.status || '—' }}</p>
          </div>
        </div>

        <!-- ── App tab ───────────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'app'" class="space-y-5">
          <!-- Diagnostics (Task 11: moved under a collapsible section) -->
          <DiagnosticsSection />

          <!-- Active year + Theme -->
          <div class="rounded-lg border border-border bg-bg-surface p-5 space-y-4">
            <h3 class="text-sm font-semibold text-text-primary">Darstellung & Jahr</h3>
            <div class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div class="w-40">
                <InputField label="Aktives Buchungsjahr">
                  <CustomSelect
                    :model-value="activeYear"
                    :options="yearOptions"
                    aria-label="Aktives Jahr"
                    @update:model-value="handleYearChange"
                  />
                </InputField>
              </div>

              <div class="flex items-center gap-3 rounded-lg border border-border bg-bg p-2.5">
                <span class="text-xs font-medium text-text-secondary">Hell / Dunkel</span>
                <ThemeToggle />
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
                <p class="text-xs text-text-muted mt-0.5">
                  Stelle sicher, dass der neue Ordner eine gültige accounting.db enthält.
                </p>
              </div>
              <Button variant="danger" size="sm" @click="resetFolder" class="shrink-0"
                >Ordner ändern</Button
              >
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

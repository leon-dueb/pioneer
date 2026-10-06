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
import { useTheme } from '../composables/useTheme'
import type { ThemeMode } from '../composables/themeState'
import { formatDateTime } from '../lib/formatters'
import PageHeader from '../components/PageHeader.vue'
import Button from '../components/ui/Button.vue'
import Input from '../components/ui/Input.vue'
import Field from '../components/ui/Field.vue'
import Select from '../components/ui/Select.vue'
import Icon from '../components/ui/Icon.vue'
import SegmentedControl from '../components/ui/SegmentedControl.vue'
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
const { mode: themeMode, setMode: setThemeMode } = useTheme()

const themeOptions: { value: ThemeMode; label: string }[] = [
  { value: 'dark', label: 'Dunkel' },
  { value: 'light', label: 'Hell' },
  { value: 'system', label: 'System' }
]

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
    return { label: 'Lädt...', className: 'bg-hover text-ink-3 border-line' }
  }

  const statusMap: Record<AppUpdateState['status'], { label: string; className: string }> = {
    disabled: { label: 'Deaktiviert', className: 'bg-hover text-ink-3 border-line' },
    idle: { label: 'Bereit', className: 'bg-hover text-ink-3 border-line' },
    checking: { label: 'Suche läuft', className: 'bg-signal-wash text-signal-text border-line' },
    available: { label: 'Verfügbar', className: 'bg-caution-wash text-caution border-caution/30' },
    downloading: {
      label: 'Wird geladen',
      className: 'bg-signal-wash text-signal-text border-line'
    },
    downloaded: {
      label: 'Bereit zum Neustart',
      className: 'bg-positive-wash text-positive border-positive/30'
    },
    installing: {
      label: 'Wird installiert',
      className: 'bg-signal-wash text-signal-text border-line'
    },
    'not-available': {
      label: 'Aktuell',
      className: 'bg-positive-wash text-positive border-positive/30'
    },
    error: { label: 'Fehler', className: 'bg-negative-wash text-negative border-negative/30' }
  }

  return statusMap[updaterState.value.status]
})

const progressPercent = computed(() => updaterState.value?.progress?.percent ?? 0)

const formatTimestamp = (value: string | null): string =>
  value ? formatDateTime(value) : 'Noch nie'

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
      <div v-if="loadError" class="rounded-md border border-negative/40 bg-negative-wash p-5">
        <h2 class="text-small font-semibold text-negative mb-1">
          Einstellungen konnten nicht geladen werden
        </h2>
        <p class="text-label text-negative/70 mb-4 break-all">{{ loadError }}</p>
        <div class="flex gap-2">
          <Button size="sm" @click="loadSettingsData">Erneut laden</Button>
          <Button variant="danger" size="sm" @click="resetFolder">Ordner zurücksetzen</Button>
        </div>
      </div>

      <!-- Tabs -->
      <div class="flex items-center border-b border-line">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          @click="activeTab = tab.id"
          class="flex items-center gap-1.5 px-4 py-2.5 text-small font-medium border-b-2 transition-colors -mb-px"
          :class="
            activeTab === tab.id
              ? 'border-signal-text text-signal-text'
              : 'border-transparent text-ink-2 hover:text-ink'
          "
        >
          <component :is="tab.icon" :size="14" />
          {{ tab.label }}
        </button>
      </div>

      <template v-if="settings">
        <!-- ── Firma tab ─────────────────────────────────────────────── -->
        <div v-if="activeTab === 'company'" class="space-y-5">
          <p class="text-small text-ink-2">
            Diese Daten erscheinen auf Rechnungen und im Jahresabschluss.
          </p>

          <div class="grid grid-cols-2 gap-4">
            <div class="col-span-2">
              <Field label="Firmenname">
                <Input v-model="settings.company.name" placeholder="Pioneer AG" />
              </Field>
            </div>
            <Field label="Strasse">
              <Input v-model="settings.company.street" placeholder="Musterstrasse" />
            </Field>
            <Field label="Hausnummer">
              <Input v-model="settings.company.street_number" placeholder="12a" />
            </Field>
            <Field label="PLZ">
              <Input v-model="settings.company.zip" placeholder="8000" />
            </Field>
            <Field label="Ort">
              <Input v-model="settings.company.city" placeholder="Zürich" />
            </Field>
            <Field label="E-Mail">
              <Input v-model="settings.company.email" type="email" placeholder="info@example.com" />
            </Field>
            <Field label="Telefon">
              <Input v-model="settings.company.phone" placeholder="+41 79 123 45 67" />
            </Field>
            <div class="col-span-2">
              <Field label="IBAN">
                <Input
                  v-model="settings.company.iban"
                  placeholder="CH93 0000 0000 0000 0000 0"
                  mono
                />
              </Field>
            </div>
          </div>

          <div class="flex justify-end pt-2">
            <Button
              variant="signal"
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
          <p class="text-small text-ink-2">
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
            <h3 class="text-small font-semibold text-ink">FAK Thurgau</h3>
            <p class="text-label text-ink-2 mt-0.5">
              Wirkt sich nur auf die sekundäre, ausdrücklich approximative Schätzung im
              Jahresabschluss aus — nie auf die Formular-14-Zahlen selbst.
            </p>
          </div>
          <FakSection />

          <div class="rounded-md border border-line bg-surface p-4">
            <p class="text-small text-ink font-medium">Rechnungsvorlagen</p>
            <p class="text-label text-ink-2 mt-1">
              Vorlagen für wiederkehrende Rechnungen liegen unter
              <router-link to="/invoice-templates" class="text-signal-text hover:underline"
                >Rechnungsvorlagen</router-link
              >.
            </p>
          </div>
        </div>

        <!-- ── API & OCR tab ─────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'api'" class="space-y-5">
          <div class="rounded-md border border-line bg-surface p-5 space-y-4">
            <div>
              <h3 class="text-small font-semibold text-ink">Gemini API Key</h3>
              <p class="text-label text-ink-2 mt-0.5">
                Für OCR-Beleganalyse (Gemini 2.5 Flash). Verschlüsselt gespeichert.
              </p>
            </div>

            <div class="flex items-center gap-2">
              <span
                class="inline-flex items-center gap-1.5 text-label px-2.5 py-1 rounded-full border"
                :class="
                  geminiConfigured
                    ? 'bg-positive-wash text-positive border-positive/30'
                    : 'bg-hover text-ink-3 border-line'
                "
              >
                <Icon :icon="geminiConfigured ? PhCheckCircle : PhXCircle" :size="12" />
                {{ geminiConfigured ? 'Konfiguriert' : 'Nicht konfiguriert' }}
              </span>
            </div>

            <Field label="Neuen Key eingeben">
              <Input
                v-model="geminiKeyInput"
                type="password"
                autocomplete="off"
                placeholder="AIza…"
              />
            </Field>

            <div class="flex flex-wrap gap-2">
              <Button
                variant="signal"
                size="sm"
                :disabled="isGeminiBusy"
                :loading="isGeminiBusy"
                @click="saveGeminiKey"
                >Speichern</Button
              >
              <Button size="sm" :disabled="isGeminiBusy" @click="testGeminiKey">Testen</Button>
              <Button
                v-if="geminiConfigured"
                variant="danger"
                size="sm"
                :disabled="isGeminiBusy"
                @click="removeGeminiKey"
                >Entfernen</Button
              >
            </div>

            <p v-if="geminiStatusMessage" class="text-label text-ink-2">
              {{ geminiStatusMessage }}
            </p>
          </div>
        </div>

        <!-- ── Updates tab ──────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'updates'" class="space-y-5">
          <div class="rounded-md border border-line bg-surface p-5 space-y-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h3 class="text-small font-semibold text-ink">App-Version</h3>
                <p class="text-label text-ink-2 mt-0.5">
                  Updates laden im Hintergrund und werden beim nächsten Neustart installiert.
                </p>
              </div>

              <span
                class="inline-flex items-center gap-1.5 text-label px-2.5 py-1 rounded-full border"
                :class="updaterStatus.className"
              >
                <Icon :icon="PhCheckCircle" :size="12" />
                {{ updaterStatus.label }}
              </span>
            </div>

            <div class="grid grid-cols-2 gap-3 text-small">
              <div class="rounded-md border border-line bg-canvas p-3">
                <p class="text-label text-ink-2 mb-1">Aktuelle Version</p>
                <p class="font-semibold text-ink">
                  {{ updaterState?.currentVersion || '—' }}
                </p>
              </div>
              <div class="rounded-md border border-line bg-canvas p-3">
                <p class="text-label text-ink-2 mb-1">Letzte Prüfung</p>
                <p class="font-semibold text-ink">
                  {{ formatTimestamp(updaterState?.lastCheckedAt ?? null) }}
                </p>
              </div>
              <div class="rounded-md border border-line bg-canvas p-3">
                <p class="text-label text-ink-2 mb-1">Neueste Version</p>
                <p class="font-semibold text-ink">
                  {{ updaterState?.latestVersion || '—' }}
                </p>
              </div>
              <div class="rounded-md border border-line bg-canvas p-3">
                <p class="text-label text-ink-2 mb-1">Release-Name</p>
                <p class="font-semibold text-ink">
                  {{ updaterState?.releaseName || '—' }}
                </p>
              </div>
            </div>

            <div
              v-if="updaterState?.status === 'downloading' && updaterState.progress"
              class="space-y-2"
            >
              <div class="flex items-center justify-between text-label text-ink-2">
                <span>Lädt im Hintergrund herunter</span>
                <span>{{ Math.round(progressPercent) }}%</span>
              </div>
              <div class="h-2 rounded-full bg-hover overflow-hidden">
                <div
                  class="h-full rounded-full bg-signal transition-all"
                  :style="{ width: `${Math.max(4, progressPercent)}%` }"
                />
              </div>
            </div>

            <div
              v-if="updaterState?.status === 'downloaded'"
              class="rounded-md border border-positive/30 bg-positive-wash p-4"
            >
              <p class="text-small font-semibold text-positive">Update bereit</p>
              <p class="text-label text-positive/80 mt-1">
                Die neue Version wurde geladen. Du kannst jetzt neu starten und installieren.
              </p>
            </div>

            <div
              v-if="updaterState?.error"
              class="rounded-md border border-negative/30 bg-negative-wash p-4"
            >
              <p class="text-small font-semibold text-negative">Update-Fehler</p>
              <p class="text-label text-negative/80 mt-1 break-all">{{ updaterState.error }}</p>
            </div>

            <div class="flex flex-wrap gap-2 pt-1">
              <Button
                variant="signal"
                size="sm"
                :disabled="isChecking || isInstalling"
                :loading="isChecking"
                @click="refreshUpdates"
              >
                Jetzt prüfen
              </Button>
              <Button
                v-if="updaterState?.status === 'downloaded'"
                size="sm"
                :disabled="isInstalling"
                :loading="isInstalling"
                @click="restartAndInstallUpdate"
              >
                Neu starten und installieren
              </Button>
            </div>

            <p class="text-label text-ink-3">Status: {{ updaterState?.status || '—' }}</p>
          </div>
        </div>

        <!-- ── App tab ───────────────────────────────────────────────── -->
        <div v-else-if="activeTab === 'app'" class="space-y-5">
          <!-- Diagnostics (Task 11: moved under a collapsible section) -->
          <DiagnosticsSection />

          <!-- Active year + Theme -->
          <div class="rounded-md border border-line bg-surface p-5 space-y-4">
            <h3 class="text-small font-semibold text-ink">Darstellung & Jahr</h3>
            <div class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div class="w-40">
                <Field label="Aktives Buchungsjahr">
                  <Select
                    :model-value="activeYear"
                    :options="yearOptions"
                    aria-label="Aktives Jahr"
                    @update:model-value="handleYearChange"
                  />
                </Field>
              </div>

              <Field label="Darstellung">
                <SegmentedControl
                  :model-value="themeMode"
                  :options="themeOptions"
                  @update:model-value="setThemeMode"
                />
              </Field>
            </div>
          </div>

          <!-- Danger zone -->
          <div class="rounded-md border border-negative/30 bg-surface p-5 space-y-4">
            <h3 class="text-small font-semibold text-negative">Gefahrenzone</h3>
            <div>
              <p class="text-label font-medium text-ink-2 mb-1.5">Aktueller Speicherort</p>
              <div class="flex items-center gap-2 bg-canvas p-2.5 rounded-md border border-line">
                <Icon :icon="PhFolder" :size="14" class="text-ink-3 shrink-0" />
                <code class="text-label text-ink-2 truncate">{{ folderPath }}</code>
              </div>
            </div>
            <div class="flex items-start justify-between gap-4 pt-2 border-t border-line">
              <div>
                <p class="text-small font-medium text-ink">Speicherort ändern</p>
                <p class="text-label text-ink-3 mt-0.5">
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
        <div class="h-4 w-1/2 rounded-sm bg-hover animate-pulse" />
        <div class="h-4 w-full rounded-sm bg-hover animate-pulse" />
        <div class="h-4 w-3/4 rounded-sm bg-hover animate-pulse" />
      </div>
    </div>
  </div>
</template>

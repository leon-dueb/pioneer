<script setup lang="ts">
import { ref, onMounted, toRaw, computed } from 'vue'
import { Plus, Trash2, CheckCircle2, Circle, Folder } from 'lucide-vue-next'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import { useTheme } from '../composables/useTheme'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import Card from '../components/ui/card/Card.vue'
import Button from '../components/ui/button/Button.vue'
import Input from '../components/ui/input/Input.vue'
import InputField from '../components/ui/InputField.vue'
import Select from '../components/ui/Select.vue'
import ThemeToggle from '../components/ui/ThemeToggle.vue'
import type { Settings, Category, Project } from '../../../shared/types'

const settings = ref<Settings | null>(null)
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])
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
} | null>(null)
const { showSuccess, showError, showInfo } = useFeedback()
const dialog = useDialog()

const { isDark } = useTheme()

const getSettingsApi = () => {
  const settingsApi = window.api?.settings
  if (!settingsApi) {
    throw new Error('Bridge API nicht verfügbar (window.api.settings fehlt). Bitte Fenster neu laden.')
  }
  return settingsApi
}

const availableYears = computed(() => {
  const current = new Date().getFullYear()
  return [current - 2, current - 1, current, current + 1, current + 2]
})

const loadSettingsData = async () => {
  loadError.value = null
  const settingsApi = getSettingsApi()

  folderPath.value = (await settingsApi.getFolder()) || 'Kein Ordner ausgewählt'

  const [loadedSettings, loadedCategories, loadedProjects, health] = await Promise.all([
    settingsApi.get(),
    settingsApi.getCategories(),
    settingsApi.getProjects(),
    settingsApi.getAppHealth()
  ])

  settings.value = loadedSettings
  categories.value = loadedCategories
  projects.value = loadedProjects
  appHealth.value = health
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
    geminiStatusMessage.value = 'Gemini API Key erfolgreich gespeichert und validiert.'
  } catch (error) {
    geminiStatusMessage.value = `Speichern fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
  } finally {
    isGeminiBusy.value = false
  }
}

const testGeminiKey = async () => {
  if (!geminiKeyInput.value.trim()) {
    geminiStatusMessage.value = 'Bitte API Key eingeben, um zu testen.'
    return
  }
  isGeminiBusy.value = true
  try {
    await window.api.settings.testGeminiKey(geminiKeyInput.value)
    geminiStatusMessage.value = 'API Key Test erfolgreich.'
  } catch (error) {
    geminiStatusMessage.value = `API Key Test fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
  } finally {
    isGeminiBusy.value = false
  }
}

const removeGeminiKey = async () => {
  const shouldRemove = await dialog.confirm({
    title: 'Gemini API Key entfernen',
    message: 'Gemini API Key wirklich entfernen?',
    confirmText: 'Entfernen',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!shouldRemove) return
  isGeminiBusy.value = true
  try {
    await window.api.settings.deleteGeminiKey()
    await refreshGeminiStatus()
    geminiStatusMessage.value = 'Gemini API Key wurde entfernt.'
    showInfo('Gemini API Key wurde entfernt.')
  } catch (error) {
    geminiStatusMessage.value = `Löschen fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
    showError(geminiStatusMessage.value)
  } finally {
    isGeminiBusy.value = false
  }
}

const saveCompanyInfo = async () => {
  if (!settings.value) return
  isSaving.value = true
  await window.api.settings.setCompany(structuredClone(toRaw(settings.value.company)))
  isSaving.value = false
}

const addAccount = () => {
  if (!settings.value) return
  settings.value.accounts.push({ name: 'Neues Konto', type: 'business', is_default: false })
  saveAccounts()
}

const removeAccount = (index: number) => {
  if (!settings.value) return
  if (settings.value.accounts[index].is_default) return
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
  const shouldReset = await dialog.confirm({
    title: 'Buchhaltungsordner ändern',
    message: 'Bist du sicher, dass du den Buchhaltungsordner ändern möchtest?',
    confirmText: 'Ordner ändern',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!shouldReset) return

  try {
    const settingsApi = getSettingsApi()
    const result = await settingsApi.resetFolder()
    if (!result.changed) {
      if (!result.canceled) {
        loadError.value = result.error
        showError(`Ordnerwechsel fehlgeschlagen: ${result.error}`)
      }
      return
    }

    showSuccess('Ordnerwechsel erfolgreich. App wird neu geladen.')
    // Full reload avoids stale renderer state while main process switches stores/DB.
    window.location.reload()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
    showError(`Ordnerwechsel fehlgeschlagen: ${loadError.value}`)
  }
}

const retryLoad = async () => {
  try {
    await loadSettingsData()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  }
}

const saveCategories = async () => {
  await window.api.settings.setCategories(structuredClone(toRaw(categories.value)))
}

const activeCategories = computed(() => {
  return categories.value.filter((c) => !c.is_archived)
})

const activeProjects = computed(() => {
  return projects.value.filter((p) => !p.is_archived)
})

const addCategory = () => {
  categories.value.push({ name: 'Neue Kategorie', is_deductible: true, is_archived: false })
  saveCategories()
}

const removeCategory = (index: number) => {
  const activeCats = categories.value.filter((c) => !c.is_archived)
  const targetCategory = activeCats[index]
  if (targetCategory) {
    targetCategory.is_archived = true
    saveCategories()
  }
}

const toggleIsDeductible = (index: number) => {
  const activeCats = categories.value.filter((c) => !c.is_archived)
  const targetCategory = activeCats[index]
  if (targetCategory) {
    targetCategory.is_deductible = !targetCategory.is_deductible
    saveCategories()
  }
}

const saveProjects = async () => {
  await window.api.settings.setProjects(structuredClone(toRaw(projects.value)))
}

const addProject = () => {
  projects.value.push({ id: crypto.randomUUID(), name: 'Neues Projekt', is_archived: false })
  saveProjects()
}

const toggleArchiveProject = (index: number) => {
  const activeProj = activeProjects.value[index]
  if (activeProj) {
    activeProj.is_archived = true
    saveProjects()
  }
}
</script>

<template>
  <div class="p-8 max-w-3xl mx-auto space-y-6 pb-20">
    <!-- Header -->
    <div>
      <h1 class="text-2xl font-bold text-text-primary">Einstellungen</h1>
      <p class="text-sm text-text-secondary mt-1">Firmendaten, Konten und App-Konfiguration.</p>
    </div>

    <div class="space-y-6">

      <Card v-if="loadError" class="p-6 border-danger/40">
        <h2 class="text-base font-semibold text-danger mb-2">Einstellungen konnten nicht geladen werden</h2>
        <p class="text-sm text-text-secondary mb-4">
          Bitte überprüfe den Buchhaltungsordner oder wähle einen anderen Speicherort.
        </p>
        <p class="text-xs text-text-muted mb-5 break-all">Fehler: {{ loadError }}</p>
        <div class="flex flex-wrap gap-3">
          <Button variant="secondary" @click="retryLoad">Erneut laden</Button>
          <Button variant="danger" @click="resetFolder">Ordner zurücksetzen</Button>
        </div>
      </Card>

      <!-- App Health Status -->
      <Card class="p-6" :class="appHealth?.dbConnected ? 'border-success-bg/30' : 'border-danger/20'">
        <div class="flex items-start justify-between">
          <div class="flex-1">
            <div class="flex items-center gap-2 mb-3">
              <CheckCircle2 v-if="appHealth?.dbConnected" class="w-5 h-5 text-success" aria-hidden="true" />
              <Circle v-else class="w-5 h-5 text-danger" aria-hidden="true" />
              <h2 class="text-base font-semibold text-text-primary">App-Status</h2>
            </div>
            <p class="text-sm text-text-secondary mb-2">
              Verbindungsstatus: <span :class="appHealth?.dbConnected ? 'text-success font-medium' : 'text-danger font-medium'">{{ appHealth?.dbConnected ? 'Verbunden' : 'Getrennt' }}</span>
            </p>
            <p class="text-xs text-text-muted">Buchhaltungsordner: {{ appHealth?.folder || 'nicht konfiguriert' }}</p>
          </div>
        </div>
      </Card>

      <template v-if="settings">

      <!-- Company Info -->
      <Card class="p-6">
        <div class="mb-5">
          <h2 class="text-base font-semibold text-text-primary">Firmendaten</h2>
          <p class="text-sm text-text-secondary mt-0.5">Diese Daten werden für Rechnungen und den Jahresabschluss verwendet.</p>
        </div>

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

        <div class="mt-6 flex justify-end">
          <Button @click="saveCompanyInfo" :disabled="isSaving" :loading="isSaving">
            Firmendaten speichern
          </Button>
        </div>
      </Card>

      <!-- Gemini OCR -->
      <Card class="p-6">
        <div class="mb-5">
          <h2 class="text-base font-semibold text-text-primary">Gemini OCR</h2>
          <p class="text-sm text-text-secondary mt-0.5">
            API Key für Beleg-Scan (Gemini 2.5 Flash). Speicherung erfolgt verschlüsselt im lokalen Secure Storage.
          </p>
        </div>

        <div class="space-y-4">
          <InputField label="Gemini API Key">
            <Input
              v-model="geminiKeyInput"
              type="password"
              autocomplete="off"
              placeholder="AIza…"
            />
          </InputField>

          <div class="flex flex-wrap items-center gap-3">
            <Button :disabled="isGeminiBusy" :loading="isGeminiBusy" @click="saveGeminiKey">
              Key speichern
            </Button>
            <Button variant="secondary" :disabled="isGeminiBusy" @click="testGeminiKey">
              Key testen
            </Button>
            <Button
              v-if="geminiConfigured"
              variant="danger"
              :disabled="isGeminiBusy"
              @click="removeGeminiKey"
            >
              Key entfernen
            </Button>
            <span
              class="text-xs px-2 py-1 rounded border"
              :class="
                geminiConfigured
                  ? 'bg-success-bg text-success border-success/30'
                  : 'bg-bg-hover text-text-secondary border-border'
              "
            >
              {{ geminiConfigured ? 'Konfiguriert' : 'Nicht konfiguriert' }}
            </span>
          </div>

          <p v-if="geminiStatusMessage" class="text-sm text-text-secondary">{{ geminiStatusMessage }}</p>
        </div>
      </Card>

      <!-- Accounts -->
      <Card class="p-6">
        <div class="flex items-start justify-between mb-5">
          <div>
            <h2 class="text-base font-semibold text-text-primary">Bankkonten</h2>
            <p class="text-sm text-text-secondary mt-0.5">Definiere deine Geschäfts- und Privatkonten.</p>
          </div>
          <Button variant="secondary" size="sm" @click="addAccount">
            <Plus class="w-4 h-4" aria-hidden="true" />
            Konto hinzufügen
          </Button>
        </div>

        <div class="space-y-2">
          <div
            v-for="(account, index) in settings.accounts"
            :key="index"
            class="flex gap-3 items-center bg-bg p-2.5 rounded-lg border border-border transition-all focus-within:border-border-strong"
          >
            <button
              @click="setDefaultAccount(index)"
              class="text-text-muted hover:text-text-primary transition-colors focus:outline-none flex-shrink-0 ml-1"
              :aria-label="account.is_default ? 'Standard-Konto' : 'Als Standard setzen'"
            >
              <CheckCircle2 v-if="account.is_default" class="w-5 h-5 text-success" aria-hidden="true" />
              <Circle v-else class="w-5 h-5" aria-hidden="true" />
            </button>
            <Input
              v-model="account.name"
              @blur="saveAccounts"
              class="flex-1 bg-transparent border-none focus-visible:ring-0 shadow-none px-2"
              placeholder="Kontoname"
            />
            <Select
              v-model="account.type"
              @change="saveAccounts"
              class="w-40"
            >
              <option value="business">Geschäftskonto</option>
              <option value="private">Privatkonto</option>
            </Select>
            <button
              @click="removeAccount(index)"
              :disabled="account.is_default"
              class="text-text-muted hover:text-danger transition-colors disabled:opacity-30 disabled:hover:text-text-muted p-1.5 focus:outline-none flex-shrink-0 rounded hover:bg-danger-bg"
              aria-label="Konto entfernen"
            >
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Card>

      <!-- Categories -->
      <Card class="p-6">
        <div class="flex items-start justify-between mb-5">
          <div>
            <h2 class="text-base font-semibold text-text-primary">Kategorien</h2>
            <p class="text-sm text-text-secondary mt-0.5">Kategorien für Einnahmen und Ausgaben.</p>
          </div>
          <Button variant="secondary" size="sm" @click="addCategory">
            <Plus class="w-4 h-4" aria-hidden="true" />
            Kategorie hinzufügen
          </Button>
        </div>

        <div class="space-y-2">
          <div
            v-for="(category, index) in activeCategories"
            :key="index"
            class="flex gap-3 items-center bg-bg p-2.5 rounded-lg border border-border transition-all focus-within:border-border-strong"
          >
            <Input
              v-model="category.name"
              @blur="saveCategories"
              class="flex-1 bg-transparent border-none focus-visible:ring-0 shadow-none px-2 font-medium"
              placeholder="Kategoriename"
            />
            <button
              @click="toggleIsDeductible(index)"
              class="text-xs px-3 py-1.5 rounded-md border transition-colors focus:outline-none flex-shrink-0"
              :class="
                category.is_deductible
                  ? 'bg-success-bg text-success border-success/30 hover:opacity-80'
                  : 'bg-bg-hover text-text-secondary border-border hover:text-text-primary'
              "
            >
              {{ category.is_deductible ? 'Abzugsfähig' : 'Nicht abzugsfähig' }}
            </button>
            <button
              @click="removeCategory(index)"
              class="text-text-muted hover:text-danger transition-colors p-1.5 focus:outline-none flex-shrink-0 rounded hover:bg-danger-bg"
              aria-label="Kategorie archivieren"
              title="Archivieren"
            >
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Card>

      <!-- Projects -->
      <Card class="p-6">
        <div class="flex items-start justify-between mb-5">
          <div>
            <h2 class="text-base font-semibold text-text-primary">Projekte</h2>
            <p class="text-sm text-text-secondary mt-0.5">Erfasse Projekte zur Filterung von Transaktionen und Rechnungen.</p>
          </div>
          <Button variant="secondary" size="sm" @click="addProject">
            <Plus class="w-4 h-4" aria-hidden="true" />
            Projekt hinzufügen
          </Button>
        </div>

        <div class="space-y-2">
          <div
            v-for="(project, index) in activeProjects"
            :key="project.id"
            class="flex gap-3 items-center bg-bg p-2.5 rounded-lg border border-border transition-all focus-within:border-border-strong"
          >
            <Input
              v-model="project.name"
              @blur="saveProjects"
              class="flex-1 bg-transparent border-none focus-visible:ring-0 shadow-none px-2 font-medium"
              placeholder="Projektname"
            />
            <button
              @click="toggleArchiveProject(index)"
              class="text-text-muted hover:text-danger transition-colors p-1.5 focus:outline-none flex-shrink-0 rounded hover:bg-danger-bg"
              aria-label="Projekt archivieren"
              title="Archivieren"
            >
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Card>

      <!-- App Configuration -->
      <Card class="p-6">
        <h2 class="text-base font-semibold text-text-primary mb-1">App-Konfiguration</h2>
        <p class="text-sm text-text-secondary mb-5">Wähle das aktuell aktive Buchungsjahr.</p>

        <div class="max-w-xs">
          <InputField label="Aktives Jahr">
            <Select :model-value="String(activeYear)" @update:model-value="handleYearChange">
              <option v-for="year in availableYears" :key="year" :value="String(year)">{{ year }}</option>
            </Select>
          </InputField>
        </div>
      </Card>

      <!-- Appearance -->
      <Card class="p-6">
        <h2 class="text-base font-semibold text-text-primary mb-1">Darstellung</h2>
        <p class="text-sm text-text-secondary mb-5">Wähle zwischen hellem und dunklem Erscheinungsbild.</p>

        <div class="flex items-center gap-4">
          <ThemeToggle />
          <span class="text-sm text-text-secondary">
            {{ isDark ? 'Dunkles Erscheinungsbild aktiv' : 'Helles Erscheinungsbild aktiv' }}
          </span>
        </div>
      </Card>

      </template>

      <!-- Danger Zone -->
      <Card class="p-6 border-danger/30">
        <h2 class="text-base font-semibold text-danger mb-5">Gefahrenzone</h2>

        <div class="space-y-5">
          <div class="flex flex-col gap-2">
            <h3 class="text-sm font-medium text-text-primary">Aktueller Speicherort</h3>
            <div class="flex items-center gap-3 bg-bg p-3 rounded-lg border border-border">
              <Folder class="w-4 h-4 text-text-muted flex-shrink-0" aria-hidden="true" />
              <code class="text-xs text-text-secondary truncate flex-1">{{ folderPath }}</code>
            </div>
            <p class="text-xs text-text-muted leading-relaxed">
              Hier werden alle PDF-Rechnungen, Belege und die Datenbank-Datei
              <code class="text-text-secondary">.app/accounting.db</code> gespeichert.
            </p>
          </div>

          <div class="pt-5 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 class="text-sm font-medium text-text-primary">Speicherort ändern</h3>
              <p class="text-xs text-text-muted mt-1 max-w-sm leading-relaxed">
                Wähle einen anderen Datenordner für deine Buchhaltung.
              </p>
              <p class="text-xs text-warning mt-2 font-medium">⚠️ Alle Daten werden neugeladen – stelle sicher, dass der neue Ordner eine gültige accounting.db enthält.</p>
            </div>
            <Button variant="danger" @click="resetFolder" class="shrink-0">
              Ordner ändern
            </Button>
          </div>
        </div>
      </Card>

      <Card v-if="!settings && !loadError" class="p-6">
        <h2 class="text-base font-semibold text-text-primary mb-2">Einstellungen werden geladen</h2>
        <div class="space-y-3 mt-4" aria-label="Lade Platzhalter">
          <div class="h-4 w-3/4 rounded bg-bg-hover animate-pulse" />
          <div class="h-4 w-full rounded bg-bg-hover animate-pulse" />
          <div class="h-4 w-2/3 rounded bg-bg-hover animate-pulse" />
        </div>
      </Card>
    </div>
  </div>
</template>

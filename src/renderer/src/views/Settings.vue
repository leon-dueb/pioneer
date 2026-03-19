<script setup lang="ts">
import { ref, onMounted, toRaw, computed } from 'vue'
import { Plus, Trash2, CheckCircle2, Circle, Folder } from 'lucide-vue-next'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import Card from '../components/ui/card/Card.vue'
import Button from '../components/ui/button/Button.vue'
import Input from '../components/ui/input/Input.vue'
import type { Settings, Category, Project } from '../../../shared/types'

const settings = ref<Settings | null>(null)
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])
const folderPath = ref<string>('')
const isSaving = ref(false)
const geminiKeyInput = ref('')
const geminiConfigured = ref(false)
const geminiStatusMessage = ref('')
const isGeminiBusy = ref(false)

const availableYears = computed(() => {
  const current = new Date().getFullYear()
  return [current - 2, current - 1, current, current + 1, current + 2]
})

onMounted(async () => {
  settings.value = await window.api.settings.get()
  folderPath.value = (await window.api.settings.getFolder()) || 'Kein Ordner ausgewählt'
  categories.value = await window.api.settings.getCategories()
  projects.value = await window.api.settings.getProjects()
  await refreshGeminiStatus()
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
    const message = error instanceof Error ? error.message : String(error)
    geminiStatusMessage.value = `Speichern fehlgeschlagen: ${message}`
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
    const message = error instanceof Error ? error.message : String(error)
    geminiStatusMessage.value = `API Key Test fehlgeschlagen: ${message}`
  } finally {
    isGeminiBusy.value = false
  }
}

const removeGeminiKey = async () => {
  if (!confirm('Gemini API Key wirklich entfernen?')) {
    return
  }

  isGeminiBusy.value = true
  try {
    await window.api.settings.deleteGeminiKey()
    await refreshGeminiStatus()
    geminiStatusMessage.value = 'Gemini API Key wurde entfernt.'
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    geminiStatusMessage.value = `Loeschen fehlgeschlagen: ${message}`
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
  settings.value.accounts.forEach((acc, i) => {
    acc.is_default = i === index
  })
  saveAccounts()
}

const saveAccounts = async () => {
  if (!settings.value) return
  await window.api.settings.setAccounts(structuredClone(toRaw(settings.value.accounts)))
}

const handleYearChange = async (e: Event) => {
  const target = e.target as HTMLSelectElement
  await updateActiveYear(parseInt(target.value))
}

const resetFolder = async () => {
  if (
    confirm(
      'Bist du sicher, dass du den Buchhaltungsordner ändern möchtest? Die App wird neu gestartet.'
    )
  ) {
    await window.api.settings.resetFolder()
  }
}

const saveCategories = async () => {
  await window.api.settings.setCategories(structuredClone(toRaw(categories.value)))
}

const addCategory = () => {
  categories.value.push({ name: 'Neue Kategorie', is_deductible: true })
  saveCategories()
}

const removeCategory = (index: number) => {
  categories.value.splice(index, 1)
  saveCategories()
}

const toggleIsDeductible = (index: number) => {
  categories.value[index].is_deductible = !categories.value[index].is_deductible
  saveCategories()
}

const saveProjects = async () => {
  await window.api.settings.setProjects(structuredClone(toRaw(projects.value)))
}

const addProject = () => {
  projects.value.push({ id: crypto.randomUUID(), name: 'Neues Projekt', is_archived: false })
  saveProjects()
}

const toggleArchiveProject = (index: number) => {
  projects.value[index].is_archived = !projects.value[index].is_archived
  saveProjects()
}
</script>

<template>
  <div class="p-8 max-w-3xl mx-auto space-y-8 pb-20">
    <div>
      <h1 class="text-3xl font-bold mb-2">Einstellungen</h1>
      <p class="text-neutral-400">Firmendaten, Konten und App-Konfiguration.</p>
    </div>

    <div v-if="settings" class="space-y-8">
      
      <!-- Company Info -->
      <Card class="p-6">
        <div class="mb-6">
          <h2 class="text-lg font-semibold shrink-0 text-white">Firmendaten</h2>
          <p class="text-sm text-neutral-500">Diese Daten werden für Rechnungen und den Jahresabschluss verwendet.</p>
        </div>
        
        <div class="grid grid-cols-2 gap-y-5 gap-x-6">
          <div class="col-span-2 space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Firmenname</label>
            <Input v-model="settings.company.name" placeholder="Pioneer AG" />
          </div>

          <div class="space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Strasse</label>
            <Input v-model="settings.company.street" placeholder="Musterstrasse" />
          </div>

          <div class="space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Hausnummer</label>
            <Input v-model="settings.company.street_number" placeholder="12a" />
          </div>

          <div class="space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">PLZ</label>
            <Input v-model="settings.company.zip" placeholder="8000" />
          </div>

          <div class="space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Ort</label>
            <Input v-model="settings.company.city" placeholder="Zürich" />
          </div>

          <div class="space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">E-Mail</label>
            <Input v-model="settings.company.email" type="email" placeholder="info@example.com" />
          </div>

          <div class="space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Telefon</label>
            <Input v-model="settings.company.phone" placeholder="+41 79 123 45 67" />
          </div>

          <div class="col-span-2 space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">IBAN</label>
            <Input v-model="settings.company.iban" placeholder="CH93 0000 0000 0000 0000 0" class="font-mono tracking-widest" />
          </div>
        </div>

        <div class="mt-8 flex justify-end">
          <Button @click="saveCompanyInfo" :disabled="isSaving">
            {{ isSaving ? 'Speichere...' : 'Firmendaten speichern' }}
          </Button>
        </div>
      </Card>

      <!-- Gemini OCR -->
      <Card class="p-6">
        <div class="mb-6">
          <h2 class="text-lg font-semibold shrink-0 text-white">Gemini OCR</h2>
          <p class="text-sm text-neutral-500">
            API Key fuer Beleg-Scan (Gemini 2.5 Flash). Speicherung erfolgt verschluesselt im lokalen Secure Storage.
          </p>
        </div>

        <div class="space-y-4">
          <div class="space-y-2">
            <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Gemini API Key</label>
            <Input
              v-model="geminiKeyInput"
              type="password"
              autocomplete="off"
              placeholder="AIza..."
            />
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <Button :disabled="isGeminiBusy" @click="saveGeminiKey">
              {{ isGeminiBusy ? 'Bitte warten...' : 'Key speichern' }}
            </Button>

            <Button variant="outline" :disabled="isGeminiBusy" @click="testGeminiKey">
              Key testen
            </Button>

            <Button
              v-if="geminiConfigured"
              variant="destructive"
              :disabled="isGeminiBusy"
              @click="removeGeminiKey"
            >
              Key entfernen
            </Button>

            <span
              class="text-xs px-2 py-1 rounded border"
              :class="
                geminiConfigured
                  ? 'bg-green-950/30 text-green-400 border-green-900/50'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800'
              "
            >
              {{ geminiConfigured ? 'Konfiguriert' : 'Nicht konfiguriert' }}
            </span>
          </div>

          <p class="text-sm text-neutral-400">{{ geminiStatusMessage }}</p>
        </div>
      </Card>

      <!-- Accounts -->
      <Card class="p-6">
        <div class="flex items-start justify-between mb-6">
          <div>
            <h2 class="text-lg font-semibold text-white">Bankkonten</h2>
            <p class="text-sm text-neutral-500">Definiere deine Geschäfts- und Privatkonten.</p>
          </div>
          <Button variant="outline" size="sm" @click="addAccount" class="gap-2">
            <Plus class="w-4 h-4" />
            Konto hinzufügen
          </Button>
        </div>

        <div class="space-y-3">
          <div
            v-for="(account, index) in settings.accounts"
            :key="index"
            class="flex gap-4 items-center bg-neutral-950 p-2.5 rounded-lg border border-neutral-800 transition-all focus-within:border-neutral-700"
          >
            <button
              @click="setDefaultAccount(index)"
              class="text-neutral-500 hover:text-white transition-colors focus:outline-none flex-shrink-0 ml-1"
              title="Als Standard setzen"
            >
              <CheckCircle2 v-if="account.is_default" class="w-5 h-5 text-green-500" />
              <Circle v-else class="w-5 h-5" />
            </button>

            <Input
              v-model="account.name"
              @blur="saveAccounts"
              class="flex-1 bg-transparent border-none focus-visible:ring-0 shadow-none px-2"
              placeholder="Kontoname"
            />

            <select
              v-model="account.type"
              @change="saveAccounts"
              class="w-40 bg-neutral-900 border border-neutral-800 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            >
              <option value="business">Geschäftskonto</option>
              <option value="private">Privatkonto</option>
            </select>

            <button
              @click="removeAccount(index)"
              :disabled="account.is_default"
              class="text-neutral-500 hover:text-red-500 transition-colors disabled:opacity-30 disabled:hover:text-neutral-500 p-2 focus:outline-none flex-shrink-0"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      </Card>

      <!-- Categories -->
      <Card class="p-6">
        <div class="flex items-start justify-between mb-6">
          <div>
            <h2 class="text-lg font-semibold text-white">Kategorien</h2>
            <p class="text-sm text-neutral-500">Kategorien für Einnahmen und Ausgaben.</p>
          </div>
          <Button variant="outline" size="sm" @click="addCategory" class="gap-2">
            <Plus class="w-4 h-4" />
            Kategorie hinzufügen
          </Button>
        </div>

        <div class="space-y-3">
          <div
            v-for="(category, index) in categories"
            :key="index"
            class="flex gap-4 items-center bg-neutral-950 p-2.5 rounded-lg border border-neutral-800 transition-all focus-within:border-neutral-700"
          >
            <Input
              v-model="category.name"
              @blur="saveCategories"
              class="flex-1 bg-transparent border-none focus-visible:ring-0 shadow-none px-2 font-medium"
              placeholder="Kategoriename"
            />

            <button
              @click="toggleIsDeductible(index)"
              class="text-sm px-3 py-1.5 rounded-md border transition-colors focus:outline-none flex-shrink-0"
              :class="category.is_deductible ? 'bg-green-950/30 text-green-500 border-green-900/50 hover:bg-green-950/50' : 'bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-white'"
              title="Klick zum Umschalten"
            >
              {{ category.is_deductible ? 'Abzugsfähig' : 'Nicht abzugsfähig' }}
            </button>

            <button
              @click="removeCategory(index)"
              class="text-neutral-500 hover:text-red-500 transition-colors p-2 focus:outline-none flex-shrink-0"
              title="Kategorie löschen"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      </Card>

      <!-- Projects -->
      <Card class="p-6">
        <div class="flex items-start justify-between mb-6">
          <div>
            <h2 class="text-lg font-semibold text-white">Projekte</h2>
            <p class="text-sm text-neutral-500">Erfasse Projekte zur Filterung von Transaktionen und Rechnungen.</p>
          </div>
          <Button variant="outline" size="sm" @click="addProject" class="gap-2">
            <Plus class="w-4 h-4" />
            Projekt hinzufügen
          </Button>
        </div>

        <div class="space-y-3">
          <div
            v-for="(project, index) in projects"
            :key="project.id"
            class="flex gap-4 items-center bg-neutral-950 p-2.5 rounded-lg border border-neutral-800 transition-all focus-within:border-neutral-700"
            :class="{ 'opacity-60': project.is_archived }"
          >
            <Input
              v-model="project.name"
              @blur="saveProjects"
              :disabled="project.is_archived"
              class="flex-1 bg-transparent border-none focus-visible:ring-0 shadow-none px-2 font-medium disabled:opacity-50"
              placeholder="Projektname"
            />

            <button
              @click="toggleArchiveProject(index)"
              class="text-sm px-3 py-1.5 rounded-md border transition-colors focus:outline-none flex-shrink-0"
              :class="project.is_archived ? 'bg-neutral-800 text-white border-neutral-700' : 'bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-white'"
            >
              {{ project.is_archived ? 'Archiviert' : 'Aktiv' }}
            </button>
          </div>
        </div>
      </Card>

      <!-- Active Year -->
      <Card class="p-6">
        <h2 class="text-lg font-semibold mb-1 text-white">App-Konfiguration</h2>
        <p class="text-sm text-neutral-500 mb-6">Wähle das aktuell aktive Buchungsjahr.</p>
        
        <div class="max-w-xs space-y-2">
          <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Aktives Jahr</label>
          <select
            :value="activeYear"
            @change="handleYearChange"
            class="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors font-medium cursor-pointer"
          >
            <option v-for="year in availableYears" :key="year" :value="year">{{ year }}</option>
          </select>
        </div>
      </Card>

      <!-- Danger Zone -->
      <Card class="p-6 border-red-900/40 bg-red-950/5">
        <h2 class="text-lg font-semibold text-red-500 mb-6">Gefahrenzone</h2>
        
        <div class="space-y-6">
          <div class="flex flex-col gap-2">
            <h3 class="font-medium text-white text-sm">Aktueller Speicherort</h3>
            <div class="flex items-center gap-3 bg-neutral-950 p-3 rounded-lg border border-neutral-800">
              <Folder class="w-4 h-4 text-neutral-500 flex-shrink-0" />
              <code class="text-xs text-neutral-400 truncate flex-1">{{ folderPath }}</code>
            </div>
            <p class="text-[13px] text-neutral-500 leading-relaxed">
              Hier werden alle PDF-Rechnungen, Belege und die Datenbank-Datei <code class="text-neutral-300">.app/accounting.db</code> gespeichert.
            </p>
          </div>

          <div class="pt-6 border-t border-neutral-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 class="font-medium text-white text-sm">Speicherort ändern</h3>
              <p class="text-[13px] text-neutral-500 mt-1 max-w-sm leading-relaxed">
                Entfernt die aktuelle Verknüpfung zum Datenordner. Die App startet neu und fragt erneut nach einem Ordner.
              </p>
            </div>
            <Button variant="destructive" @click="resetFolder" class="shrink-0">
              Ordner zurücksetzen
            </Button>
          </div>
        </div>
      </Card>
    </div>
  </div>
</template>

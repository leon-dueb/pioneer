<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { useFeedback } from '../composables/useFeedback'
import { useDialog } from '../composables/useDialog'
import { useShortcut } from '../composables/useShortcuts'
import PageShell from '../components/ui/PageShell.vue'
import Button from '../components/ui/Button.vue'
import CompanySection from '../components/settings/CompanySection.vue'
import CategoriesSection from '../components/settings/CategoriesSection.vue'
import ProjectsSection from '../components/settings/ProjectsSection.vue'
import BookkeepingSection from '../components/settings/BookkeepingSection.vue'
import ApiSection from '../components/settings/ApiSection.vue'
import AppearanceSection from '../components/settings/AppearanceSection.vue'
import AppSection from '../components/settings/AppSection.vue'
import UpdatesSection from '../components/settings/UpdatesSection.vue'
import type { Settings } from '../../../shared/types'

// The ids double as `?tab=` deep links, so existing ones stay as they are.
const SECTIONS = [
  {
    id: 'company',
    label: 'Firma',
    description: 'Diese Daten erscheinen auf Rechnungen und im Jahresabschluss.'
  },
  {
    id: 'stammdaten',
    label: 'Kategorien & Projekte',
    description:
      'Archivierte Einträge bleiben auf bestehenden Buchungen sichtbar, stehen für neue aber nicht mehr zur Auswahl.'
  },
  {
    id: 'buchhaltung',
    label: 'Buchhaltung',
    description: 'Beiträge, die der Jahresabschluss zusätzlich schätzt.'
  },
  {
    id: 'api',
    label: 'API & OCR',
    description: 'Der Schlüssel für die automatische Belegerkennung.'
  },
  {
    id: 'darstellung',
    label: 'Darstellung',
    description: 'Wirkt sofort und gilt nur auf diesem Gerät.'
  },
  {
    id: 'app',
    label: 'App',
    description: 'Buchungsjahr, Speicherort und Zustand der Datenbank.'
  },
  {
    id: 'updates',
    label: 'Updates',
    description: 'Updates laden im Hintergrund und werden beim nächsten Neustart installiert.'
  }
] as const

type SectionId = (typeof SECTIONS)[number]['id']

const isSectionId = (value: unknown): value is SectionId =>
  SECTIONS.some((section) => section.id === value)

const route = useRoute()
const router = useRouter()
const { showSuccess, showError } = useFeedback()
const dialog = useDialog()

const settings = ref<Settings | null>(null)
const folderPath = ref('')
const loadError = ref<string | null>(null)

const activeId = computed<SectionId>(() => {
  const tab = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
  return isSectionId(tab) ? tab : 'company'
})
const active = computed(() => SECTIONS.find((section) => section.id === activeId.value)!)

function selectSection(id: SectionId): void {
  if (id === activeId.value) return
  void router.replace({ query: { ...route.query, tab: id } })
}

// One save model for every section: a form section edits a draft and saves it with its own
// Speichern button or ⌘S; instant controls apply on change and have no button. Switching
// sections goes through the route, so both guards below cover leaving a dirty draft.
type FormSection = { dirty: boolean; save: () => Promise<boolean> }
const sectionRef = ref<Partial<FormSection> | null>(null)

useShortcut('save', () => void sectionRef.value?.save?.())

async function confirmDiscard(): Promise<boolean> {
  if (!sectionRef.value?.dirty) return true
  return dialog.confirm({
    title: 'Ungespeicherte Änderungen',
    message: 'Deine Änderungen in diesem Bereich sind noch nicht gespeichert. Trotzdem wechseln?',
    confirmText: 'Verwerfen',
    cancelText: 'Bleiben',
    variant: 'danger'
  })
}

onBeforeRouteUpdate(confirmDiscard)
onBeforeRouteLeave(confirmDiscard)

const getSettingsApi = () => {
  if (!window.api?.settings) throw new Error('Bridge API nicht verfügbar.')
  return window.api.settings
}

async function loadSettingsData(): Promise<void> {
  loadError.value = null
  try {
    const api = getSettingsApi()
    folderPath.value = (await api.getFolder()) || 'Kein Ordner ausgewählt'
    settings.value = await api.get()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  }
}

onMounted(loadSettingsData)

async function changeFolder(): Promise<void> {
  const ok = await dialog.confirm({
    title: 'Speicherort ändern?',
    message:
      'Pioneer lädt danach die Buchhaltung aus dem neuen Ordner. Er muss eine gültige accounting.db enthalten.',
    confirmText: 'Ordner wählen',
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
    showSuccess('Ordner gewechselt. Pioneer lädt neu.')
    window.location.reload()
  } catch (error) {
    showError(
      `Ordnerwechsel fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}
</script>

<template>
  <PageShell
    title="Einstellungen"
    subtitle="Firmendaten, Kategorien und Projekte, Belegerkennung und App."
  >
    <div v-if="loadError" class="max-w-measure rounded-md border border-line bg-surface p-4">
      <h2 class="text-heading font-semibold text-negative">
        Einstellungen konnten nicht geladen werden
      </h2>
      <p class="mt-1 text-small break-all text-ink-2">{{ loadError }}</p>
      <p class="mt-1 text-small text-ink-2">
        Lade sie erneut oder wähle einen anderen Buchhaltungsordner.
      </p>
      <div class="mt-4 flex gap-2">
        <Button size="sm" @click="loadSettingsData">Erneut laden</Button>
        <Button variant="danger" size="sm" @click="changeFolder">Ordner wählen</Button>
      </div>
    </div>

    <div v-else-if="settings" class="flex items-start gap-8">
      <nav aria-label="Bereiche" class="sticky top-0 w-48 shrink-0">
        <ul class="flex flex-col gap-0.5">
          <li v-for="section in SECTIONS" :key="section.id">
            <button
              type="button"
              class="flex h-control w-full items-center rounded-sm px-3 text-left text-body transition-colors duration-hover ease-out"
              :class="
                section.id === activeId
                  ? 'bg-pressed text-ink'
                  : 'text-ink-2 hover:bg-hover hover:text-ink'
              "
              :aria-current="section.id === activeId ? 'page' : undefined"
              @click="selectSection(section.id)"
            >
              {{ section.label }}
            </button>
          </li>
        </ul>
      </nav>

      <section class="min-w-0 max-w-measure flex-1" :aria-labelledby="`settings-${active.id}`">
        <header class="mb-6">
          <h2 :id="`settings-${active.id}`" class="text-heading font-semibold text-ink">
            {{ active.label }}
          </h2>
          <p class="mt-1 text-small text-ink-2">{{ active.description }}</p>
        </header>

        <CompanySection
          ref="sectionRef"
          v-if="activeId === 'company'"
          :company="settings.company"
          @saved="loadSettingsData"
        />
        <div v-else-if="activeId === 'stammdaten'" class="space-y-8">
          <CategoriesSection />
          <ProjectsSection />
        </div>
        <BookkeepingSection
          ref="sectionRef"
          v-else-if="activeId === 'buchhaltung'"
          :app="settings.app"
          @saved="loadSettingsData"
        />
        <ApiSection ref="sectionRef" v-else-if="activeId === 'api'" />
        <AppearanceSection v-else-if="activeId === 'darstellung'" />
        <AppSection
          v-else-if="activeId === 'app'"
          :folder-path="folderPath"
          @change-folder="changeFolder"
        />
        <UpdatesSection v-else-if="activeId === 'updates'" />
      </section>
    </div>
  </PageShell>
</template>

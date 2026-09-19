<script setup lang="ts">
// Task 11 (Pioneer refinement): categories/projects management moved into
// Settings ("Stammdaten" tab — see Settings.vue). This route now renders
// the exact same CategoriesSection/ProjectsSection components (not a
// second copy of the logic) so /organisation and /einstellungen?tab=stammdaten
// can never drift into two competing editors for the same data while both
// routes exist. router.ts is lead-owned (not in this task's file list), so
// this view is kept working rather than deleted; see the Task 11 report for
// the exact redirect the lead should wire up (/organisation → /settings?tab=stammdaten)
// once ready to retire this route and the Sidebar nav entry that points at it.
import { ref } from 'vue'
import PageShell from '../components/ui/PageShell.vue'
import Tabs from '../components/ui/Tabs.vue'
import CategoriesSection from '../components/settings/CategoriesSection.vue'
import ProjectsSection from '../components/settings/ProjectsSection.vue'

const activeTab = ref<'categories' | 'projects'>('categories')
</script>

<template>
  <PageShell
    title="Organisation"
    subtitle="Kategorien für Ausgaben (steuerlich relevant) und Projekte für die Auswertung. Auch unter Einstellungen → Stammdaten verfügbar."
    narrow
  >
    <div class="space-y-5">
      <Tabs
        :model-value="activeTab"
        :tabs="[
          { id: 'categories', label: 'Kategorien' },
          { id: 'projects', label: 'Projekte' }
        ]"
        @update:model-value="activeTab = $event as 'categories' | 'projects'"
      />

      <CategoriesSection v-if="activeTab === 'categories'" />
      <ProjectsSection v-else />
    </div>
  </PageShell>
</template>

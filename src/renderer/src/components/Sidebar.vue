<script setup lang="ts">
import {
  PhSquaresFour,
  PhReceipt,
  PhArrowFatLineDown,
  PhArrowsLeftRight,
  PhPackage,
  PhUsers,
  PhTag,
  PhChartBar,
  PhGear,
  PhCalendar,
  PhList,
  PhCaretRight,
  PhFilePdf,
  PhClock,
  PhFileText,
} from '@phosphor-icons/vue'
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import { pendingDropFile } from '../composables/usePendingFile'
import ThemeToggle from './ui/ThemeToggle.vue'

const route = useRoute()
const router = useRouter()
const isCollapsed = ref(localStorage.getItem('sidebar-collapsed') === 'true')
const isDragOver = ref(false)
const showYearPicker = ref(false)

const toggle = () => {
  isCollapsed.value = !isCollapsed.value
  localStorage.setItem('sidebar-collapsed', String(isCollapsed.value))
  if (isCollapsed.value) showYearPicker.value = false
}

const availableYears = computed(() => {
  const y = new Date().getFullYear()
  return [y - 2, y - 1, y, y + 1, y + 2]
})

const handleYearSelect = async (year: number) => {
  await updateActiveYear(year)
  showYearPicker.value = false
}

const isRouteActive = (path: string) => {
  if (path === '/dashboard') return route.path === '/dashboard' || route.path === '/'
  return route.path === path || route.path.startsWith(`${path}/`)
}

function onDropZoneDragOver(e: DragEvent) {
  e.preventDefault()
  isDragOver.value = true
}

function onDropZoneDragLeave() {
  isDragOver.value = false
}

function onDropZoneDrop(e: DragEvent) {
  e.preventDefault()
  isDragOver.value = false
  const file = e.dataTransfer?.files?.[0]
  if (!file) return
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return
  pendingDropFile.value = file
  router.push('/expenses/new')
}

const navGroups = [
  {
    items: [
      { name: 'Übersicht',      path: '/dashboard',    icon: PhSquaresFour },
      { name: 'Alle Buchungen', path: '/transactions', icon: PhArrowsLeftRight },
      { name: 'Zeiterfassung',  path: '/time-tracking', icon: PhClock },
      { name: 'Ausgaben',       path: '/expenses',     icon: PhArrowFatLineDown },
      { name: 'Rechnungen',     path: '/invoices',     icon: PhReceipt },
    ],
  },
  {
    items: [
      { name: 'Anlagen', path: '/assets',    icon: PhPackage },
      { name: 'Kunden',  path: '/customers', icon: PhUsers },
    ],
  },
  {
    items: [
      { name: 'Organisation',    path: '/organisation', icon: PhTag },
      { name: 'Vorlagen',        path: '/invoice-templates', icon: PhFileText },
      { name: 'Jahresabschluss', path: '/year-end',     icon: PhChartBar },
    ],
  },
]
</script>

<template>
  <aside
    :class="[
      'flex flex-col h-full bg-bg-sidebar border-r border-border text-text-secondary transition-all duration-200 ease-in-out shrink-0',
      isCollapsed ? 'w-14' : 'w-56',
    ]"
  >
    <!-- Header / drag region -->
    <div
      class="border-b border-border shrink-0 select-none flex items-end pt-9 pb-2 min-h-[56px]"
      :class="isCollapsed ? 'justify-center px-2' : 'justify-start px-3'"
      style="-webkit-app-region: drag"
    >
      <button
        @click="toggle"
        class="p-1.5 rounded-md hover:bg-bg-hover text-text-muted hover:text-text-primary transition-colors"
        :title="isCollapsed ? 'Navigation öffnen' : 'Navigation schließen'"
        style="-webkit-app-region: no-drag"
      >
        <PhList :size="16" />
      </button>
    </div>

    <!-- Navigation -->
    <nav class="flex-1 p-2 overflow-y-auto overflow-x-hidden" aria-label="Hauptnavigation">
      <template v-for="(group, gi) in navGroups" :key="gi">
        <div
          v-if="gi > 0"
          class="my-1 border-t border-border-subtle"
        />
        <div class="space-y-0.5">
          <router-link
            v-for="item in group.items"
            :key="item.path"
            :to="item.path"
            :title="isCollapsed ? item.name : undefined"
            :aria-current="isRouteActive(item.path) ? 'page' : undefined"
            class="ui-noselect flex h-10 items-center gap-2.5 px-2.5 rounded-md border-l-[3px] text-sm transition-colors hover:bg-bg-hover hover:text-text-primary min-w-0"
            :class="
              isRouteActive(item.path)
                ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-semibold border-l-accent'
                : 'text-text-secondary border-l-transparent'
            "
          >
            <component :is="item.icon" :size="17" class="shrink-0" />
            <span v-if="!isCollapsed" class="truncate">{{ item.name }}</span>
          </router-link>
        </div>
      </template>
    </nav>

    <!-- PDF drop zone -->
    <div class="px-2 pb-1 shrink-0">
      <div
        @dragover="onDropZoneDragOver"
        @dragleave="onDropZoneDragLeave"
        @drop="onDropZoneDrop"
        class="rounded-lg border border-dashed transition-colors cursor-default"
        :class="isDragOver
          ? 'border-accent bg-accent-bg'
          : 'border-border-subtle hover:border-border'"
        :title="isCollapsed ? 'PDF ablegen → Neue Ausgabe' : undefined"
      >
        <div
          v-if="!isCollapsed"
          class="flex flex-col items-center gap-1 py-3 px-2 text-center pointer-events-none"
        >
          <PhFilePdf :size="18" class="text-text-muted" :class="isDragOver ? 'text-accent' : ''" />
          <span class="text-xs text-text-muted leading-tight" :class="isDragOver ? 'text-accent' : ''">
            PDF ablegen
          </span>
        </div>
        <div v-else class="flex items-center justify-center py-2 pointer-events-none">
          <PhFilePdf :size="16" class="text-text-muted" :class="isDragOver ? 'text-accent' : ''" />
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="p-2 border-t border-border space-y-0.5 shrink-0">
      <!-- Settings -->
      <router-link
        to="/settings"
        :title="isCollapsed ? 'Einstellungen' : undefined"
        :aria-current="route.path === '/settings' ? 'page' : undefined"
        class="ui-noselect flex h-10 items-center gap-2.5 px-2.5 rounded-md border-l-[3px] text-sm transition-colors hover:bg-bg-hover hover:text-text-primary"
        :class="
          route.path === '/settings'
            ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-semibold border-l-accent'
            : 'text-text-secondary border-l-transparent'
        "
      >
        <PhGear :size="17" class="shrink-0" />
        <span v-if="!isCollapsed">Einstellungen</span>
      </router-link>

      <!-- Year picker -->
      <div class="relative">
        <button
          @click="showYearPicker = !showYearPicker"
          :title="isCollapsed ? `Jahr: ${activeYear}` : undefined"
          class="ui-noselect w-full flex h-10 items-center gap-2.5 px-2.5 rounded-md border-l-[3px] text-sm hover:bg-bg-hover text-text-secondary hover:text-text-primary transition-colors border-l-transparent"
        >
          <PhCalendar :size="17" class="shrink-0" />
          <span v-if="!isCollapsed" class="flex-1 text-left tabular-nums">{{ activeYear }}</span>
          <PhCaretRight
            v-if="!isCollapsed"
            :size="12"
            class="text-text-muted transition-transform duration-150"
            :class="showYearPicker ? 'rotate-90' : ''"
          />
        </button>

        <!-- Year popover -->
        <Transition name="popover">
          <div
            v-if="showYearPicker"
            class="absolute bottom-full mb-1 bg-bg-elevated border border-border rounded-lg shadow-lg py-1 z-50"
            :class="isCollapsed ? 'left-10 w-28' : 'left-0 w-full'"
          >
            <button
              v-for="year in availableYears"
              :key="year"
              @click="handleYearSelect(year)"
              class="w-full px-3 py-1.5 text-sm text-left transition-colors hover:bg-bg-hover"
              :class="year === activeYear ? 'text-accent font-semibold' : 'text-text-primary'"
            >
              {{ year }}
            </button>
          </div>
        </Transition>
      </div>

      <!-- Theme toggle (only expanded) -->
      <div v-if="!isCollapsed" class="px-2 pt-1">
        <ThemeToggle />
      </div>
    </div>
  </aside>
</template>

<style scoped>
.popover-enter-active { transition: opacity 0.1s ease, transform 0.1s ease; }
.popover-leave-active { transition: opacity 0.08s ease; }
.popover-enter-from,
.popover-leave-to { opacity: 0; transform: translateY(4px); }
</style>

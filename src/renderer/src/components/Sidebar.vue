<script setup lang="ts">
import {
  PhHouse,
  PhTrayArrowDown,
  PhTrayArrowUp,
  PhTable,
  PhCoins,
  PhAddressBook,
  PhCalculator,
  PhFiles,
  PhBuildings,
  PhTimer,
  PhGear,
  PhList,
  PhFilePdf,
  PhCaretDown,
  PhTrash
} from '@phosphor-icons/vue'
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { pendingDropFile } from '../composables/usePendingFile'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import { useFeedback } from '../composables/useFeedback'

const route = useRoute()
const router = useRouter()
const { showError } = useFeedback()
const isCollapsed = ref(localStorage.getItem('sidebar-collapsed') === 'true')
const isDragOver = ref(false)

const toggle = () => {
  isCollapsed.value = !isCollapsed.value
  localStorage.setItem('sidebar-collapsed', String(isCollapsed.value))
}

// ── Year switcher ────────────────────────────────────────────────────────
// Presentational control over the existing activeYear/updateActiveYear
// mechanism (composables/useAppState.ts) — no new year-tracking state here.
//
// There is no backend query for "years that actually have data" (the spec
// asks to "show data-bearing years"), and adding one means new IPC/main
// surface outside this task's file scope (main.css/App.vue/router.ts/
// Sidebar.vue/PageHeader.vue/ui/*/useAppState.ts/useTheme.ts only). As an
// interim measure this offers a broadened static range (current-4..+1,
// wider than Settings.vue's pre-existing current±2) PLUS free-text entry,
// which covers "allow an explicit new year" exactly and approximates
// "data-bearing years" without fabricating a query result.
const yearMenuOpen = ref(false)
const yearInput = ref('')
const yearTriggerRef = ref<HTMLButtonElement | null>(null)
const yearMenuRef = ref<HTMLElement | null>(null)
const yearMenuId = 'sidebar-year-menu'

const yearOptions = computed(() => {
  const current = new Date().getFullYear()
  const years = new Set<number>([
    current - 4,
    current - 3,
    current - 2,
    current - 1,
    current,
    current + 1,
    activeYear.value
  ])
  return Array.from(years).sort((a, b) => b - a)
})

function openYearMenu() {
  if (isCollapsed.value) return
  yearMenuOpen.value = true
  yearInput.value = String(activeYear.value)
  nextTick(() => {
    yearMenuRef.value?.querySelector<HTMLElement>('button, input')?.focus()
  })
}

function closeYearMenu(restoreFocus = true) {
  yearMenuOpen.value = false
  if (restoreFocus) yearTriggerRef.value?.focus()
}

async function chooseYear(year: number) {
  if (!Number.isFinite(year)) return
  closeYearMenu()
  if (year === activeYear.value) return
  try {
    await updateActiveYear(year)
  } catch (error) {
    showError(
      `Jahr konnte nicht gewechselt werden: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

function submitCustomYear() {
  const parsed = Number.parseInt(yearInput.value, 10)
  if (!Number.isFinite(parsed) || String(parsed) !== yearInput.value.trim()) {
    showError('Bitte ein gültiges Jahr eingeben (z.B. 2027).')
    return
  }
  void chooseYear(parsed)
}

function onYearMenuKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    closeYearMenu()
  }
}

function onClickOutsideYearMenu(e: MouseEvent) {
  const target = e.target as Node
  if (yearTriggerRef.value?.contains(target)) return
  if (yearMenuRef.value?.contains(target)) return
  closeYearMenu(false)
}

watch(yearMenuOpen, (open) => {
  if (open) {
    document.addEventListener('mousedown', onClickOutsideYearMenu)
    document.addEventListener('keydown', onYearMenuKeydown)
  } else {
    document.removeEventListener('mousedown', onClickOutsideYearMenu)
    document.removeEventListener('keydown', onYearMenuKeydown)
  }
})

onUnmounted(() => {
  document.removeEventListener('mousedown', onClickOutsideYearMenu)
  document.removeEventListener('keydown', onYearMenuKeydown)
})

const isRouteActive = (path: string) => {
  if (path === '/dashboard') return route.path === '/dashboard' || route.path === '/'
  if (path === '/transactions')
    return (
      route.path === path || route.path.startsWith(`${path}/`) || route.path.startsWith('/buchung/')
    )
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
      { name: 'Übersicht', path: '/dashboard', icon: PhHouse },
      { name: 'Buchungen', path: '/transactions', icon: PhTable },
      { name: 'Rechnungen', path: '/invoices', icon: PhTrayArrowDown },
      { name: 'Ausgaben', path: '/expenses', icon: PhTrayArrowUp },
      { name: 'Abschreibungen', path: '/assets', icon: PhCoins }
    ]
  },
  {
    items: [
      { name: 'Zeiterfassung', path: '/time-tracking', icon: PhTimer },
      { name: 'Kunden', path: '/customers', icon: PhAddressBook },
      { name: 'Organisation', path: '/organisation', icon: PhBuildings },
      { name: 'Vorlagen', path: '/invoice-templates', icon: PhFiles }
    ]
  },
  {
    items: [{ name: 'Jahresabschluss', path: '/year-end', icon: PhCalculator }]
  }
]
</script>

<template>
  <aside
    :class="[
      'flex flex-col h-full bg-bg-sidebar border-r border-border text-text-secondary transition-all duration-200 ease-in-out shrink-0',
      isCollapsed ? 'w-14' : 'w-56'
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

    <!-- Year switcher -->
    <div
      v-if="!isCollapsed"
      class="relative px-3 pt-2 pb-1 shrink-0 border-b border-border-subtle"
      style="-webkit-app-region: no-drag"
    >
      <button
        ref="yearTriggerRef"
        type="button"
        class="ui-noselect inline-flex items-center gap-1.5 h-7 px-1.5 -mx-1.5 rounded-md text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-bg-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        aria-haspopup="true"
        :aria-expanded="yearMenuOpen"
        :aria-controls="yearMenuId"
        @click="yearMenuOpen ? closeYearMenu() : openYearMenu()"
      >
        <span>{{ activeYear }}</span>
        <PhCaretDown
          :size="12"
          :class="yearMenuOpen ? 'rotate-180' : ''"
          class="transition-transform text-text-muted"
        />
      </button>

      <div
        v-if="yearMenuOpen"
        :id="yearMenuId"
        ref="yearMenuRef"
        class="absolute left-2 top-full mt-1 z-[var(--z-dropdown)] w-52 bg-bg-elevated border border-border rounded-lg shadow-lg p-2"
      >
        <p class="px-1 pb-1.5 text-[11px] uppercase tracking-wide text-text-muted">Geschäftsjahr</p>
        <div class="grid grid-cols-3 gap-1 mb-2">
          <button
            v-for="year in yearOptions"
            :key="year"
            type="button"
            class="h-8 rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            :class="
              year === activeYear
                ? 'bg-accent text-accent-ink font-semibold'
                : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
            "
            @click="chooseYear(year)"
          >
            {{ year }}
          </button>
        </div>
        <form
          class="flex items-center gap-1.5 border-t border-border-subtle pt-2"
          @submit.prevent="submitCustomYear"
        >
          <label class="sr-only" for="sidebar-year-custom-input">Anderes Jahr eingeben</label>
          <input
            id="sidebar-year-custom-input"
            v-model="yearInput"
            type="text"
            inputmode="numeric"
            placeholder="Anderes Jahr"
            class="flex-1 h-8 min-w-0 px-2 text-sm rounded-md border border-[var(--input-border)] bg-[var(--input-bg)] text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <button
            type="submit"
            class="h-8 px-2.5 rounded-md text-sm font-medium bg-accent text-accent-ink hover:bg-accent-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            OK
          </button>
        </form>
      </div>
    </div>

    <!-- Navigation -->
    <nav class="flex-1 p-2 overflow-y-auto overflow-x-hidden" aria-label="Hauptnavigation">
      <template v-for="(group, gi) in navGroups" :key="gi">
        <div v-if="gi > 0" class="my-1 border-t border-border-subtle" />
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
        :class="
          isDragOver ? 'border-accent bg-accent-bg' : 'border-border-subtle hover:border-border'
        "
        :title="isCollapsed ? 'PDF ablegen → Neue Ausgabe' : undefined"
      >
        <div
          v-if="!isCollapsed"
          class="flex flex-col items-center gap-1 py-3 px-2 text-center pointer-events-none"
        >
          <PhFilePdf :size="18" class="text-text-muted" :class="isDragOver ? 'text-accent' : ''" />
          <span
            class="text-xs text-text-muted leading-tight"
            :class="isDragOver ? 'text-accent' : ''"
          >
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
      <!-- Trash -->
      <router-link
        to="/trash"
        :title="isCollapsed ? 'Papierkorb' : undefined"
        :aria-current="route.path === '/trash' ? 'page' : undefined"
        class="ui-noselect flex h-10 items-center gap-2.5 px-2.5 rounded-md border-l-[3px] text-sm transition-colors hover:bg-bg-hover hover:text-text-primary"
        :class="
          route.path === '/trash'
            ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-semibold border-l-accent'
            : 'text-text-secondary border-l-transparent'
        "
      >
        <PhTrash :size="17" class="shrink-0" />
        <span v-if="!isCollapsed">Papierkorb</span>
      </router-link>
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
    </div>
  </aside>
</template>

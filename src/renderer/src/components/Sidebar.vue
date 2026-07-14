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
} from '@phosphor-icons/vue'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { pendingDropFile } from '../composables/usePendingFile'

const route = useRoute()
const router = useRouter()
const isCollapsed = ref(localStorage.getItem('sidebar-collapsed') === 'true')
const isDragOver = ref(false)

const toggle = () => {
  isCollapsed.value = !isCollapsed.value
  localStorage.setItem('sidebar-collapsed', String(isCollapsed.value))
}

const isRouteActive = (path: string) => {
  if (path === '/dashboard') return route.path === '/dashboard' || route.path === '/'
  if (path === '/transactions') return route.path === path || route.path.startsWith(`${path}/`) || route.path.startsWith('/buchung/')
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
      { name: 'Abschreibungen', path: '/assets', icon: PhCoins },
    ],
  },
  {
    items: [
      { name: 'Zeiterfassung', path: '/time-tracking', icon: PhTimer },
      { name: 'Kunden', path: '/customers', icon: PhAddressBook },
      { name: 'Organisation', path: '/organisation', icon: PhBuildings },
      { name: 'Vorlagen', path: '/invoice-templates', icon: PhFiles },
    ],
  },
  {
    items: [
      { name: 'Jahresabschluss', path: '/year-end', icon: PhCalculator },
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

    </div>
  </aside>
</template>

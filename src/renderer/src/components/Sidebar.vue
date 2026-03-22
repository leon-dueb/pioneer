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
} from '@phosphor-icons/vue'
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import ThemeToggle from './ui/ThemeToggle.vue'

const route = useRoute()
const isCollapsed = ref(localStorage.getItem('sidebar-collapsed') === 'true')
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

const navItems = [
  { name: 'Übersicht',       path: '/dashboard',      icon: PhSquaresFour },
  { name: 'Rechnungen',      path: '/invoices',       icon: PhReceipt },
  { name: 'Ausgaben',        path: '/expenses',       icon: PhArrowFatLineDown },
  { name: 'Alle Buchungen',  path: '/transactions',   icon: PhArrowsLeftRight },
  { name: 'Anlagen',         path: '/assets',         icon: PhPackage },
  { name: 'Kunden',          path: '/customers',      icon: PhUsers },
  { name: 'Organisation',    path: '/organisation',   icon: PhTag },
  { name: 'Jahresabschluss', path: '/year-end',       icon: PhChartBar },
]
</script>

<template>
  <aside
    :class="[
      'flex flex-col h-full bg-bg-sidebar border-r border-border text-text-secondary transition-all duration-200 ease-in-out shrink-0',
      isCollapsed ? 'w-12' : 'w-52',
    ]"
  >
    <!-- Header -->
    <div
      class="flex items-center h-12 border-b border-border shrink-0"
      :class="isCollapsed ? 'justify-center px-2' : 'justify-between px-3'"
    >
      <span v-if="!isCollapsed" class="text-sm font-semibold text-text-primary tracking-tight select-none">
        Pioneer
      </span>
      <button
        @click="toggle"
        class="p-1.5 rounded-md hover:bg-bg-hover text-text-muted hover:text-text-primary transition-colors"
        :title="isCollapsed ? 'Navigation öffnen' : 'Navigation schließen'"
      >
        <PhList :size="16" />
      </button>
    </div>

    <!-- Navigation -->
    <nav class="flex-1 p-2 space-y-0.5 overflow-y-auto overflow-x-hidden" aria-label="Hauptnavigation">
      <router-link
        v-for="item in navItems"
        :key="item.path"
        :to="item.path"
        :title="isCollapsed ? item.name : undefined"
        :aria-current="isRouteActive(item.path) ? 'page' : undefined"
        class="flex items-center gap-2.5 px-2 py-2 rounded-md text-sm transition-colors hover:bg-bg-hover hover:text-text-primary min-w-0"
        :class="
          isRouteActive(item.path)
            ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium'
            : 'text-text-secondary'
        "
      >
        <component :is="item.icon" :size="17" class="shrink-0" />
        <span v-if="!isCollapsed" class="truncate">{{ item.name }}</span>
      </router-link>
    </nav>

    <!-- Footer -->
    <div class="p-2 border-t border-border space-y-0.5 shrink-0">
      <!-- Settings -->
      <router-link
        to="/settings"
        :title="isCollapsed ? 'Einstellungen' : undefined"
        :aria-current="route.path === '/settings' ? 'page' : undefined"
        class="flex items-center gap-2.5 px-2 py-2 rounded-md text-sm transition-colors hover:bg-bg-hover hover:text-text-primary"
        :class="
          route.path === '/settings'
            ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium'
            : 'text-text-secondary'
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
          class="w-full flex items-center gap-2.5 px-2 py-2 rounded-md text-sm hover:bg-bg-hover text-text-secondary hover:text-text-primary transition-colors"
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

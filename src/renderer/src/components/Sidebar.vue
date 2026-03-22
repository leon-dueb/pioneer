<script setup lang="ts">
import {
  LayoutDashboard,
  ArrowRightLeft,
  FileText,
  Box,
  Users,
  FolderOpen,
  Calculator,
  Settings
} from 'lucide-vue-next'
import { computed } from 'vue'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import ThemeToggle from './ui/ThemeToggle.vue'

const availableYears = computed(() => {
  const current = new Date().getFullYear()
  return [current - 2, current - 1, current, current + 1, current + 2]
})

const handleYearChange = async (e: Event) => {
  const target = e.target as HTMLSelectElement
  await updateActiveYear(parseInt(target.value))
}

const navItems = [
  { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { name: 'Rechnungen', path: '/invoices', icon: FileText },
  { name: 'Ausgaben', path: '/expenses', icon: ArrowRightLeft },
  { name: 'Alle Buchungen', path: '/transactions', icon: ArrowRightLeft },
  { name: 'Assets', path: '/assets', icon: Box },
  { name: 'Kunden', path: '/customers', icon: Users },
  { name: 'Projekte', path: '/projects', icon: FolderOpen },
  { name: 'Jahresabschluss', path: '/year-end', icon: Calculator }
]
</script>

<template>
  <aside
    class="flex flex-col w-64 h-full bg-bg-sidebar border-r border-border text-text-secondary"
  >
    <div class="p-6 flex items-center justify-between">
      <h1 class="text-xl font-bold text-text-primary tracking-wide">Pioneer</h1>
    </div>

    <div class="px-4 pb-4 border-b border-border mb-4">
      <label class="text-xs uppercase text-text-muted font-semibold mb-2 ml-1 block tracking-wider"
        >Aktives Jahr</label
      >
      <select
        :value="activeYear"
        @change="handleYearChange"
        class="w-full bg-bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent transition-colors cursor-pointer"
      >
        <option v-for="year in availableYears" :key="year" :value="year">{{ year }}</option>
      </select>
    </div>

    <nav class="flex-1 px-4 space-y-1 overflow-y-auto" aria-label="Hauptnavigation">
      <router-link
        v-for="item in navItems"
        :key="item.path"
        :to="item.path"
        :aria-current="$route.path === item.path ? 'page' : undefined"
        class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-bg-hover hover:text-text-primary group"
        active-class="bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium"
      >
        <component
          :is="item.icon"
          class="w-[18px] h-[18px] text-text-muted group-hover:text-text-primary"
          :class="{ 'text-text-primary': $route.path === item.path }"
        />
        {{ item.name }}
      </router-link>
    </nav>

    <div class="p-4 border-t border-border">
      <div class="flex items-center justify-between">
        <router-link
          to="/settings"
          :aria-current="$route.path === '/settings' ? 'page' : undefined"
          class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-bg-hover hover:text-text-primary group"
          active-class="bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium"
        >
          <Settings
            class="w-[18px] h-[18px] text-text-muted group-hover:text-text-primary"
            :class="{ 'text-text-primary': $route.path === '/settings' }"
          />
          Einstellungen
        </router-link>
        <ThemeToggle />
      </div>
    </div>
  </aside>
</template>

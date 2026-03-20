<script setup lang="ts">
import {
  LayoutDashboard,
  ArrowRightLeft,
  FileText,
  Box,
  Users,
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
  { name: 'E&A', path: '/transactions', icon: ArrowRightLeft },
  { name: 'Rechnungen', path: '/invoices', icon: FileText },
  { name: 'Assets', path: '/assets', icon: Box },
  { name: 'Kunden', path: '/customers', icon: Users },
  { name: 'Jahresabschluss', path: '/year-end', icon: Calculator }
]
</script>

<template>
  <aside
    class="flex flex-col w-64 h-full bg-neutral-950 border-r border-neutral-800 text-neutral-300"
  >
    <div class="p-6 flex items-center justify-between">
      <h1 class="text-xl font-bold text-white tracking-wide">Pioneer</h1>
    </div>

    <div class="px-4 pb-4 border-b border-neutral-800 mb-4">
      <label class="text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1 block tracking-wider"
        >Aktives Jahr</label
      >
      <select
        :value="activeYear"
        @change="handleYearChange"
        class="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors cursor-pointer"
      >
        <option v-for="year in availableYears" :key="year" :value="year">{{ year }}</option>
      </select>
    </div>

    <nav class="flex-1 px-4 space-y-1 overflow-y-auto">
      <router-link
        v-for="item in navItems"
        :key="item.path"
        :to="item.path"
        class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-neutral-800 hover:text-white group"
        active-class="bg-neutral-800 text-white font-medium"
      >
        <component
          :is="item.icon"
          class="w-[18px] h-[18px] text-neutral-400 group-hover:text-white"
          :class="{ 'text-white': $route.path === item.path }"
        />
        {{ item.name }}
      </router-link>
    </nav>

    <div class="p-4 border-t border-neutral-800">
      <div class="flex items-center justify-between">
        <router-link
          to="/settings"
          class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-neutral-800 hover:text-white group"
          active-class="bg-neutral-800 text-white font-medium"
        >
          <Settings
            class="w-[18px] h-[18px] text-neutral-400 group-hover:text-white"
            :class="{ 'text-white': $route.path === '/settings' }"
          />
          Einstellungen
        </router-link>
        <ThemeToggle />
      </div>
    </div>
  </aside>
</template>

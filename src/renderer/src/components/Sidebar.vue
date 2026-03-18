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
import { ref, onMounted } from 'vue'

const activeYear = ref(2026) // Will connect to settingsStore later

onMounted(async () => {
  const settings = await window.api.settings.get()
  activeYear.value = settings.app.active_year
})

const updateYear = async () => {
  await window.api.settings.setActiveYear(activeYear.value)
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
        v-model="activeYear"
        @change="updateYear"
        class="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors cursor-pointer"
      >
        <option :value="2025">2025</option>
        <option :value="2026">2026</option>
        <option :value="2027">2027</option>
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
    </div>
  </aside>
</template>

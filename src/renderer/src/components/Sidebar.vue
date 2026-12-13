<script setup lang="ts">
import { computed, onMounted, ref, watch, type Component } from 'vue'
import { isNavigationFailure, NavigationFailureType, useRoute, useRouter } from 'vue-router'
import {
  PhAddressBook,
  PhCaretUpDown,
  PhCoins,
  PhFilePdf,
  PhFlag,
  PhGear,
  PhHouse,
  PhPlus,
  PhSidebarSimple,
  PhTable,
  PhTimer,
  PhTrash,
  PhTrayArrowDown,
  PhTrayArrowUp
} from '@phosphor-icons/vue'
import Logo from './ui/Logo.vue'
import Button from './ui/Button.vue'
import IconButton from './ui/IconButton.vue'
import Menu, { type MenuEntry } from './ui/Menu.vue'
import Tooltip from './ui/Tooltip.vue'
import { activeYear, updateActiveYear } from '../composables/useAppState'
import { captureItems, captureMenuOpen } from '../composables/useCaptureMenu'
import {
  setPendingFile,
  takePendingFile,
  type PendingFileKind
} from '../composables/usePendingFile'
import { refreshTrashCount, trashCount, trashPulse } from '../composables/useTrashCount'
import { useFeedback } from '../composables/useFeedback'
import { useUpdater } from '../composables/useUpdater'

const route = useRoute()
const router = useRouter()
const { showError } = useFeedback()

const isMac = window.appShell.platform === 'darwin'
const captureKbd = isMac ? '⌘N' : 'Ctrl N'

// ─── Collapse ─────────────────────────────────────────────────────

const COLLAPSED_KEY = 'sidebar-collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'true'
  } catch {
    return false
  }
}

const collapsed = ref(readCollapsed())

function toggleCollapsed(): void {
  collapsed.value = !collapsed.value
  try {
    localStorage.setItem(COLLAPSED_KEY, String(collapsed.value))
  } catch {
    // Without storage the sidebar still toggles; it just starts expanded next time.
  }
}

// ─── Year switcher ────────────────────────────────────────────────

const yearMenuOpen = ref(false)
const yearsWithData = ref<number[]>([])

async function loadYears(): Promise<void> {
  try {
    yearsWithData.value = await window.api.reports.years()
  } catch (error) {
    showError(
      `Die Geschäftsjahre konnten nicht geladen werden: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

watch(yearMenuOpen, (open) => {
  if (open) void loadYears()
})

async function chooseYear(year: number): Promise<void> {
  if (year === activeYear.value) return
  try {
    await updateActiveYear(year)
  } catch (error) {
    showError(
      `Das Geschäftsjahr konnte nicht gewechselt werden: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

const yearEntries = computed<MenuEntry[]>(() => {
  const current = new Date().getFullYear()
  // Last year stays reachable for catching up on bookings before any exist.
  const years = new Set([
    ...yearsWithData.value,
    current - 1,
    current,
    current + 1,
    activeYear.value
  ])
  return [
    { heading: 'Geschäftsjahr' },
    ...[...years]
      .sort((a, b) => b - a)
      .map((year) => ({
        label: String(year),
        checked: year === activeYear.value,
        onSelect: () => void chooseYear(year)
      }))
  ]
})

// ─── Capture ──────────────────────────────────────────────────────

const captureEntries: MenuEntry[] = captureItems.map((item) => ({
  label: item.label,
  icon: item.icon,
  onSelect: () => void router.push(item.path)
}))

// ─── Navigation ───────────────────────────────────────────────────

type NavItem = { name: string; path: string; icon: Component; also?: string[] }

const navItems: NavItem[] = [
  { name: 'Übersicht', path: '/dashboard', icon: PhHouse },
  { name: 'Einnahmen', path: '/invoices', icon: PhTrayArrowDown, also: ['/income'] },
  { name: 'Ausgaben', path: '/expenses', icon: PhTrayArrowUp },
  { name: 'Buchungen', path: '/transactions', icon: PhTable },
  { name: 'Anlagen', path: '/assets', icon: PhCoins },
  { name: 'Zeiterfassung', path: '/time-tracking', icon: PhTimer },
  { name: 'Kunden', path: '/customers', icon: PhAddressBook },
  { name: 'Jahresabschluss', path: '/year-end', icon: PhFlag }
]

const footerItems: NavItem[] = [
  { name: 'Papierkorb', path: '/trash', icon: PhTrash },
  { name: 'Einstellungen', path: '/settings', icon: PhGear }
]

function underPath(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`)
}

function isActive(item: NavItem): boolean {
  if (item.path === '/dashboard' && route.path === '/') return true
  return [item.path, ...(item.also ?? [])].some((base) => underPath(route.path, base))
}

function rowClass(item: NavItem): string[] {
  return [
    'flex h-control items-center gap-2 rounded-sm text-body transition-colors duration-hover ease-out select-none',
    collapsed.value ? 'w-control justify-center' : 'px-2',
    isActive(item) ? 'bg-pressed font-medium text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'
  ]
}

// ─── Update hint ──────────────────────────────────────────────────
// A waiting update is otherwise only visible under Einstellungen → Updates.

const { state: updateState } = useUpdater()
const updateWaiting = computed(() => {
  const status = updateState.value?.status
  return status === 'downloaded' || (status === 'available' && !!updateState.value?.manualInstall)
})

function linkTarget(item: NavItem): string {
  return item.path === '/settings' && updateWaiting.value ? '/settings?tab=updates' : item.path
}

// ─── Trash count ──────────────────────────────────────────────────

onMounted(() => void refreshTrashCount())
watch(
  () => route.path,
  () => void refreshTrashCount()
)
watch(activeYear, () => void refreshTrashCount())

// Each delete makes the bin gulp and its count roll up; re-keying restarts the animation.
const gulps = ref(0)
watch(trashPulse, () => {
  gulps.value += 1
})

function gulpKey(item: NavItem): number {
  return item.path === '/trash' ? gulps.value : 0
}

// ─── PDF drop ─────────────────────────────────────────────────────

const isDragOver = ref(false)
const dropMenuOpen = ref(false)
const droppedFile = ref<File | null>(null)

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

function onDragOver(event: DragEvent): void {
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  isDragOver.value = true
}

function onDrop(event: DragEvent): void {
  event.preventDefault()
  isDragOver.value = false
  const file = event.dataTransfer?.files?.[0]
  if (!file) return
  if (!isPdf(file)) {
    showError('Nur PDF-Dateien können hier abgelegt werden.')
    return
  }
  droppedFile.value = file
  dropMenuOpen.value = true
}

async function captureDrop(kind: PendingFileKind): Promise<void> {
  const file = droppedFile.value
  if (!file) return
  droppedFile.value = null
  setPendingFile(file, kind)
  const failure = await router.push(kind === 'expense' ? '/expenses/new' : '/income/import')
  // Navigation was cancelled (e.g. "Bleiben" on unsaved changes): don't leave the file waiting.
  // Already on that editor, the open page picks the file up itself.
  if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated)) {
    takePendingFile(kind)
  }
}

watch(dropMenuOpen, (open) => {
  if (!open) droppedFile.value = null
})

const dropEntries: MenuEntry[] = [
  { heading: 'PDF erfassen als' },
  { label: 'Ausgabe', icon: PhTrayArrowUp, onSelect: () => void captureDrop('expense') },
  { label: 'Einnahme', icon: PhTrayArrowDown, onSelect: () => void captureDrop('income') }
]
</script>

<template>
  <aside
    class="flex h-full shrink-0 flex-col overflow-hidden border-r border-line bg-sidebar text-ink-2 transition-[width] duration-travel ease-travel"
    :class="collapsed ? 'w-sidebar-collapsed' : 'w-sidebar'"
  >
    <!-- The macOS traffic lights sit at x14/y14; this strip keeps them clear and the window draggable. -->
    <div v-if="isMac" class="app-drag h-10 shrink-0" />

    <div
      class="flex shrink-0 px-3"
      :class="[
        isMac ? 'app-drag' : 'pt-3',
        collapsed ? 'flex-col items-center gap-2' : 'h-control items-center justify-between'
      ]"
    >
      <Logo :size="20" :wordmark="!collapsed" />
      <IconButton
        class="app-no-drag"
        :icon="PhSidebarSimple"
        :label="collapsed ? 'Navigation ausklappen' : 'Navigation einklappen'"
        @click="toggleCollapsed"
      />
    </div>

    <div class="flex shrink-0 flex-col gap-2 px-3 pt-4" :class="collapsed && 'items-center'">
      <Menu v-model:open="yearMenuOpen" :items="yearEntries" :side="collapsed ? 'right' : 'bottom'">
        <template #trigger>
          <button
            type="button"
            :aria-label="`Geschäftsjahr ${activeYear} wechseln`"
            :title="collapsed ? `Geschäftsjahr ${activeYear}` : undefined"
            class="flex items-center rounded-sm border border-line bg-surface text-ink transition-colors duration-hover ease-out hover:bg-hover data-[state=open]:bg-hover"
            :class="
              collapsed
                ? 'h-control-sm w-full justify-center text-label font-semibold tabular'
                : 'h-control w-full justify-between gap-2 px-2 text-body font-semibold tabular'
            "
          >
            <span v-if="!collapsed" class="text-label font-normal text-ink-2">Geschäftsjahr</span>
            <span>{{ activeYear }}</span>
            <PhCaretUpDown
              v-if="!collapsed"
              class="size-icon-dense shrink-0 text-ink-3"
              aria-hidden="true"
            />
          </button>
        </template>
      </Menu>

      <Menu
        v-model:open="captureMenuOpen"
        :items="captureEntries"
        :side="collapsed ? 'right' : 'bottom'"
      >
        <template #trigger>
          <IconButton v-if="collapsed" :icon="PhPlus" :label="`Erfassen (${captureKbd})`" />
          <Button v-else class="w-full" :icon="PhPlus" :kbd="captureKbd">Erfassen</Button>
        </template>
      </Menu>
    </div>

    <nav class="flex-1 overflow-x-hidden overflow-y-auto px-3 pt-4" aria-label="Hauptnavigation">
      <ul class="flex flex-col gap-0.5">
        <li v-for="item in navItems" :key="item.path">
          <Tooltip :text="item.name" side="right" :disabled="!collapsed">
            <RouterLink
              :to="item.path"
              :aria-label="collapsed ? item.name : undefined"
              :aria-current="isActive(item) ? 'page' : undefined"
              :class="rowClass(item)"
            >
              <component
                :is="item.icon"
                :weight="isActive(item) ? 'fill' : 'regular'"
                class="size-icon shrink-0"
                aria-hidden="true"
              />
              <span v-if="!collapsed" class="truncate">{{ item.name }}</span>
            </RouterLink>
          </Tooltip>
        </li>
      </ul>
    </nav>

    <div class="shrink-0 px-3 pb-2">
      <Menu v-model:open="dropMenuOpen" :items="dropEntries" side="right" align="end" disabled>
        <template #trigger>
          <div
            class="flex h-control items-center gap-2 rounded-sm border border-dashed text-small transition-colors duration-hover ease-out"
            :class="[
              collapsed ? 'justify-center' : 'px-2',
              isDragOver ? 'border-line-control bg-hover text-ink' : 'border-line text-ink-3'
            ]"
            :title="collapsed ? 'PDF hier ablegen' : undefined"
            @dragover="onDragOver"
            @dragleave="isDragOver = false"
            @drop="onDrop"
          >
            <PhFilePdf class="pointer-events-none size-icon shrink-0" aria-hidden="true" />
            <span v-if="!collapsed" class="pointer-events-none truncate">PDF hier ablegen</span>
          </div>
        </template>
      </Menu>
    </div>

    <ul class="flex shrink-0 flex-col gap-0.5 border-t border-line p-3">
      <li v-for="item in footerItems" :key="item.path">
        <Tooltip :text="item.name" side="right" :disabled="!collapsed">
          <RouterLink
            :to="linkTarget(item)"
            :aria-label="collapsed ? item.name : undefined"
            :aria-current="isActive(item) ? 'page' : undefined"
            :class="rowClass(item)"
          >
            <component
              :is="item.icon"
              :key="gulpKey(item)"
              :weight="isActive(item) ? 'fill' : 'regular'"
              class="size-icon shrink-0"
              :class="gulpKey(item) > 0 && 'gulp'"
              aria-hidden="true"
            />
            <template v-if="!collapsed">
              <span class="flex-1 truncate">{{ item.name }}</span>
              <span
                v-if="item.path === '/trash' && trashCount > 0"
                :key="gulps"
                class="text-label tabular text-ink-3"
                :class="gulps > 0 && 'count-up'"
              >
                {{ trashCount }}
              </span>
              <span
                v-if="item.path === '/settings' && updateWaiting"
                class="text-label font-medium text-signal-text"
              >
                Update
              </span>
            </template>
          </RouterLink>
        </Tooltip>
      </li>
    </ul>
  </aside>
</template>

<style scoped>
.app-drag {
  -webkit-app-region: drag;
}

.app-no-drag {
  -webkit-app-region: no-drag;
}

.gulp {
  animation: bin-gulp var(--duration-travel) var(--ease-moment);
}

@keyframes bin-gulp {
  40% {
    scale: 1.25 0.85;
  }
  70% {
    scale: 0.92 1.08;
  }
}

.count-up {
  animation: count-up var(--duration-travel) var(--ease-travel);
}

@keyframes count-up {
  from {
    translate: 0 var(--space-2);
    opacity: 0;
  }
}
</style>

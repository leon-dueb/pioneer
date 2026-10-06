import { computed, ref, type ComputedRef, type Ref } from 'vue'
import {
  resolveTheme,
  resolveThemeMode,
  THEME_STORAGE_KEY,
  type Theme,
  type ThemeMode
} from './themeState'

type UseThemeApi = {
  mode: Ref<ThemeMode>
  theme: ComputedRef<Theme>
  setMode: (mode: ThemeMode) => void
  init: () => void
}

const systemQuery = window.matchMedia('(prefers-color-scheme: dark)')
const mode = ref<ThemeMode>(resolveThemeMode(localStorage.getItem(THEME_STORAGE_KEY)))
const systemPrefersDark = ref(systemQuery.matches)
const theme = computed(() => resolveTheme(mode.value, systemPrefersDark.value))

function apply(): void {
  document.documentElement.setAttribute('data-theme', theme.value)
}

export function useTheme(): UseThemeApi {
  function setMode(next: ThemeMode): void {
    mode.value = next
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Storage unavailable: the choice still applies for this session.
    }
    apply()
  }

  function init(): void {
    systemQuery.addEventListener('change', (event) => {
      systemPrefersDark.value = event.matches
      apply()
    })
    apply()
  }

  return { mode, theme, setMode, init }
}

import { ref } from 'vue'
import { resolveInitialTheme } from './themeState'

type UseThemeApi = {
  isDark: ReturnType<typeof ref<boolean>>
  toggle: () => void
  init: () => void
}

// Module-level reactive state — shared across all callers. Previously a
// fresh install (no stored preference) fell back to
// matchMedia('(prefers-color-scheme: dark)'); the design spec instead
// wants dark as the default for new settings specifically — see
// resolveInitialTheme in ./themeState.ts.
const storedTheme = localStorage.getItem('pioneer-theme')
const isDark = ref(resolveInitialTheme(storedTheme))

export function useTheme(): UseThemeApi {
  function toggle(): void {
    isDark.value = !isDark.value
    localStorage.setItem('pioneer-theme', isDark.value ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', isDark.value)
  }

  function init(): void {
    document.documentElement.classList.toggle('dark', isDark.value)
  }

  return { isDark, toggle, init }
}

import { ref } from 'vue'

type UseThemeApi = {
  isDark: ReturnType<typeof ref<boolean>>
  toggle: () => void
  init: () => void
}

// Module-level reactive state — shared across all callers
const storedTheme = localStorage.getItem('pioneer-theme')
const isDark = ref(
  storedTheme !== null
    ? storedTheme === 'dark'
    : window.matchMedia('(prefers-color-scheme: dark)').matches
)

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

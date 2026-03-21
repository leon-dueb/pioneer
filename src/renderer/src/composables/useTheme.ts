import { ref } from 'vue'

type UseThemeApi = {
  isDark: ReturnType<typeof ref<boolean>>
  toggle: () => void
  init: () => void
}

export function useTheme(): UseThemeApi {
  const isDark = ref(localStorage.getItem('pioneer-theme') === 'dark')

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

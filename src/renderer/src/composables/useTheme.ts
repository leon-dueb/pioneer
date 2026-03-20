import { ref } from 'vue'

export function useTheme() {
  const isDark = ref(localStorage.getItem('pioneer-theme') === 'dark')

  function toggle() {
    isDark.value = !isDark.value
    localStorage.setItem('pioneer-theme', isDark.value ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', isDark.value)
  }

  function init() {
    document.documentElement.classList.toggle('dark', isDark.value)
  }

  return { isDark, toggle, init }
}

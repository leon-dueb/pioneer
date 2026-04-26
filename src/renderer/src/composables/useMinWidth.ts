import { onMounted, onUnmounted, ref, type Ref } from 'vue'

export function useMinWidth(minWidth: number): Ref<boolean> {
  const matches = ref(false)
  let mediaQuery: MediaQueryList | null = null

  const sync = (event?: MediaQueryListEvent): void => {
    if (event) {
      matches.value = event.matches
      return
    }
    matches.value = mediaQuery?.matches ?? false
  }

  onMounted(() => {
    mediaQuery = window.matchMedia(`(min-width: ${minWidth}px)`)
    sync()
    mediaQuery.addEventListener('change', sync)
  })

  onUnmounted(() => {
    mediaQuery?.removeEventListener('change', sync)
    mediaQuery = null
  })

  return matches
}

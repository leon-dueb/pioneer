import { ref, watch, type Ref } from 'vue'
import type { TimeEntry } from '../../../shared/types'

export function useTimeTracking(year: Ref<number>): {
  entries: Ref<TimeEntry[]>
  loading: Ref<boolean>
  error: Ref<string | null>
  load: () => Promise<void>
} {
  const entries = ref<TimeEntry[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      entries.value = await window.api.timeTracking.list(year.value)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Unbekannter Fehler'
    } finally {
      loading.value = false
    }
  }

  watch(year, () => {
    load()
  })

  load()

  return { entries, loading, error, load }
}

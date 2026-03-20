import { ref, watch, type Ref } from 'vue'
import type { Invoice } from '../../../shared/types'

export function useInvoices(
  year: Ref<number>
): {
  invoices: Ref<Invoice[]>
  loading: Ref<boolean>
  error: Ref<string | null>
  load: () => Promise<void>
} {
  const invoices = ref<Invoice[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      invoices.value = await window.api.invoices.list(year.value)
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

  return { invoices, loading, error, load }
}

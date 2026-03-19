import { ref, watch, type Ref } from 'vue'
import type { Invoice } from '../../../shared/types'

export function useInvoices(
  year: Ref<number>
): {
  invoices: Ref<Invoice[]>
  loading: Ref<boolean>
  load: () => Promise<void>
} {
  const invoices = ref<Invoice[]>([])
  const loading = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    try {
      invoices.value = await window.api.invoices.list(year.value)
    } finally {
      loading.value = false
    }
  }

  watch(year, () => {
    load()
  })

  load()

  return { invoices, loading, load }
}

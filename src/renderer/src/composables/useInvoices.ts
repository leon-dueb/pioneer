import { ref, watch, type Ref } from 'vue'
import type { Invoice } from '../../../shared/types'

export function useInvoices(year: Ref<number>): {
  invoices: Ref<Invoice[]>
  loading: Ref<boolean>
  error: Ref<string | null>
  load: () => Promise<void>
  upsertLocal: (invoice: Invoice) => void
  removeLocal: (id: number) => void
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

  function upsertLocal(invoice: Invoice): void {
    const index = invoices.value.findIndex((entry) => entry.id === invoice.id)
    if (index >= 0) {
      invoices.value[index] = invoice
      return
    }

    invoices.value = [invoice, ...invoices.value]
  }

  function removeLocal(id: number): void {
    invoices.value = invoices.value.filter((entry) => entry.id !== id)
  }

  watch(year, () => {
    load()
  })

  load()

  return { invoices, loading, error, load, upsertLocal, removeLocal }
}

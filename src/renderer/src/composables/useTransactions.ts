import { ref, watch, type Ref } from 'vue'
import type { Transaction } from '../../../shared/types'

export function useTransactions(year: Ref<number>) {
  const transactions = ref<Transaction[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load() {
    loading.value = true
    error.value = null
    try {
      transactions.value = await window.api.transactions.list(year.value)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Unbekannter Fehler'
    } finally {
      loading.value = false
    }
  }

  // Reload when year changes
  watch(year, () => {
    load()
  })

  // Load initially
  load()

  return { transactions, loading, error, load }
}

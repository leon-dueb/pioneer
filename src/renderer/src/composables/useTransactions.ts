import { ref, watch, type Ref } from 'vue'
import type { Transaction } from '../../../shared/types'

export function useTransactions(year: Ref<number>) {
  const transactions = ref<Transaction[]>([])
  const loading = ref(false)

  async function load() {
    loading.value = true
    try {
      transactions.value = await window.api.transactions.list(year.value)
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

  return { transactions, loading, load }
}

import { ref, watch, type Ref } from 'vue'
import type { Transaction } from '../../../shared/types'
import { errorMessage } from '../lib/error-message'

type UseTransactionsResult = {
  transactions: Ref<Transaction[]>
  loading: Ref<boolean>
  error: Ref<string | null>
  load: () => Promise<void>
  upsertLocal: (transaction: Transaction) => void
  removeLocal: (id: number) => void
}

export function useTransactions(year: Ref<number>): UseTransactionsResult {
  const transactions = ref<Transaction[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      transactions.value = await window.api.transactions.list(year.value)
    } catch (e) {
      error.value = errorMessage(e)
    } finally {
      loading.value = false
    }
  }

  function upsertLocal(transaction: Transaction): void {
    const index = transactions.value.findIndex((entry) => entry.id === transaction.id)
    if (index >= 0) {
      transactions.value[index] = transaction
      return
    }

    transactions.value = [transaction, ...transactions.value]
  }

  function removeLocal(id: number): void {
    transactions.value = transactions.value.filter((entry) => entry.id !== id)
  }

  // Reload when year changes
  watch(year, () => {
    load()
  })

  // Load initially
  load()

  return { transactions, loading, error, load, upsertLocal, removeLocal }
}

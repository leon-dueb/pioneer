import { ref } from 'vue'
import type { PaymentStatus, Transaction } from '../../../shared/types'
import { useFeedback } from './useFeedback'

export function useTransactionStatusQuickEdit(
  upsertLocal: (transaction: Transaction) => void
): {
  isStatusSaving: (id: number) => boolean
  updateRowStatus: (row: Record<string, unknown>, nextStatus: string) => Promise<void>
} {
  const { showError } = useFeedback()
  const statusSavingById = ref<Record<number, boolean>>({})

  const isStatusSaving = (id: number): boolean => !!statusSavingById.value[id]

  const setStatusSaving = (id: number, pending: boolean): void => {
    statusSavingById.value = {
      ...statusSavingById.value,
      [id]: pending,
    }
  }

  const updateRowStatus = async (row: Record<string, unknown>, nextStatus: string): Promise<void> => {
    const id = Number(row.id)
    if (!id) return

    setStatusSaving(id, true)
    try {
      const updated = await window.api.transactions.update(id, {
        payment_status: nextStatus as PaymentStatus,
      })
      upsertLocal(updated)
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Statuswechsel fehlgeschlagen.')
    } finally {
      setStatusSaving(id, false)
    }
  }

  return {
    isStatusSaving,
    updateRowStatus,
  }
}
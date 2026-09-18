import { ref } from 'vue'
import type { AccountType, PaymentStatus, Transaction } from '../../../shared/types'
import { useFeedback } from './useFeedback'

/** Mirrors PaymentDialog.vue's own defaulting chain: default-of-type, else first-of-type, else a
 * hardcoded fallback — used only for the quick-status-pill path, which stays a one-click action
 * rather than opening a form. */
async function resolveDefaultBusinessAccount(): Promise<AccountType> {
  try {
    const settings = await window.api.settings.get()
    const accounts = settings.accounts ?? []
    const resolved =
      accounts.find((account) => account.type === 'business' && account.is_default) ||
      accounts.find((account) => account.type === 'business') ||
      accounts[0]
    return resolved?.type ?? 'business'
  } catch {
    return 'business'
  }
}

export function useTransactionStatusQuickEdit(upsertLocal: (transaction: Transaction) => void): {
  isStatusSaving: (id: number) => boolean
  updateRowStatus: (row: Record<string, unknown>, nextStatus: string) => Promise<void>
} {
  const { showError } = useFeedback()
  const statusSavingById = ref<Record<number, boolean>>({})

  const isStatusSaving = (id: number): boolean => !!statusSavingById.value[id]

  const setStatusSaving = (id: number, pending: boolean): void => {
    statusSavingById.value = {
      ...statusSavingById.value,
      [id]: pending
    }
  }

  const updateRowStatus = async (
    row: Record<string, unknown>,
    nextStatus: string
  ): Promise<void> => {
    const id = Number(row.id)
    if (!id) return
    const currentStatus = row.payment_status as string | null

    setStatusSaving(id, true)
    try {
      // Transition INTO 'paid': capture a real payment date + account via recordPayment instead
      // of a bare status mutation. Quick-status pill stays quick — default date=today,
      // account=default business account — rather than opening a dialog.
      if (nextStatus === 'paid') {
        if (currentStatus === 'paid') return
        const account = await resolveDefaultBusinessAccount()
        const updated = await window.api.transactions.recordPayment(id, {
          date: new Date().toISOString().slice(0, 10),
          account
        })
        upsertLocal(updated)
        return
      }

      // Transition OUT of 'paid' (any other status value the pill offers): always go through
      // undoPayment so date/account revert consistently, no matter which value was clicked.
      if (currentStatus === 'paid') {
        const updated = await window.api.transactions.undoPayment(id)
        upsertLocal(updated)
        return
      }

      const updated = await window.api.transactions.update(id, {
        payment_status: nextStatus as PaymentStatus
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
    updateRowStatus
  }
}

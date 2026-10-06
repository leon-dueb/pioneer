import { todayIso } from '../lib/dates'
import { ref } from 'vue'
import type { PaymentStatus, Transaction } from '../../../shared/types'
import { useFeedback } from './useFeedback'
import { resolveDefaultBusinessAccount } from '../lib/defaultAccount'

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

    // A legacy pre-Task-5 row with payment_status === null means "paid, unknown date" (see
    // createExpenseService.recordPayment's own comment) and carries no payment date/account to
    // revert from. Without this guard, clicking anything but "Bezahlt" on such a row would fall
    // through to the generic update below and silently flip it to 'to_pay' — the exact
    // "reinterpreted as unpaid" the design spec forbids for historical rows.
    if (currentStatus === null && nextStatus !== 'paid') {
      showError(
        'Historische Buchung ohne Zahlungsdetails — der Status kann hier nicht geändert werden.'
      )
      return
    }

    setStatusSaving(id, true)
    try {
      // Transition INTO 'paid': capture a real payment date + account via recordPayment instead
      // of a bare status mutation. Quick-status pill stays quick — default date=today,
      // account=default business account — rather than opening a dialog.
      if (nextStatus === 'paid') {
        if (currentStatus === 'paid') return
        const account = await resolveDefaultBusinessAccount()
        const updated = await window.api.transactions.recordPayment(id, {
          date: todayIso(),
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

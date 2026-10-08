// Delete without asking, then offer to undo: soft deletes land in the Papierkorb as one batch,
// and the toast's "Rückgängig" restores exactly that batch.
import { errorMessage } from '../lib/error-message'
import { droppingKey, dropRow, refreshTrashCount, trashPulse } from './useTrashCount'
import { useToast } from './useToast'

export interface SoftDeleteOptions {
  /** The softDelete IPC call, e.g. () => window.api.transactions.softDelete(id). */
  run: () => Promise<{ batchId: string }>
  /** What was deleted, for "<label> gelöscht.", e.g. "Ausgabe". */
  label: string
  /** The deleted row's LedgerTable key: the row drops toward the bin before onDone runs. */
  key?: string | number
  /** After a successful delete, e.g. drop the row locally and move the selection. */
  onDone?: () => void | Promise<void>
  /** After an undo restored the batch, e.g. reload the list. */
  onRestored?: () => void | Promise<void>
}

export function useSoftDelete(): { softDelete: (options: SoftDeleteOptions) => Promise<boolean> } {
  const toast = useToast()

  /** Resolves true once deleted; a failed delete shows an error toast and resolves false. */
  async function softDelete(options: SoftDeleteOptions): Promise<boolean> {
    // The row is still on screen while it drops; a second delete of it would hit a deleted record.
    if (options.key != null && options.key === droppingKey.value) return false
    let batchId: string
    try {
      ;({ batchId } = await options.run())
    } catch (error) {
      toast.error(`${options.label} konnte nicht gelöscht werden: ${errorMessage(error)}`)
      return false
    }
    if (options.key != null) await dropRow(options.key)
    // The bin gulps once the count it shows has gone up.
    void refreshTrashCount().then(() => {
      trashPulse.value += 1
    })
    try {
      await options.onDone?.()
    } finally {
      // Another row may have started its own drop meanwhile; leave that one alone.
      if (droppingKey.value === options.key) droppingKey.value = null
    }

    toast.show('success', `${options.label} gelöscht.`, {
      label: 'Rückgängig',
      // A throw here keeps the toast open and shows the reason (useToast.runAction).
      run: async () => {
        const result = await window.api.trash.restore(batchId)
        if (!result.restored) throw new Error(result.reason)
        void refreshTrashCount()
        await options.onRestored?.()
      }
    })
    return true
  }

  return { softDelete }
}

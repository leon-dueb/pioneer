// Delete without asking, then offer to undo: soft deletes land in the Papierkorb as one batch,
// and the toast's "Rückgängig" restores exactly that batch.
import { refreshTrashCount } from './useTrashCount'
import { useToast } from './useToast'

export interface SoftDeleteOptions {
  /** The softDelete IPC call, e.g. () => window.api.transactions.softDelete(id). */
  run: () => Promise<{ batchId: string }>
  /** What was deleted, for "<label> gelöscht.", e.g. "Ausgabe". */
  label: string
  /** After a successful delete, e.g. drop the row locally and move the selection. */
  onDone?: () => void | Promise<void>
  /** After an undo restored the batch, e.g. reload the list. */
  onRestored?: () => void | Promise<void>
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useSoftDelete(): { softDelete: (options: SoftDeleteOptions) => Promise<boolean> } {
  const toast = useToast()

  /** Resolves true once deleted; a failed delete shows an error toast and resolves false. */
  async function softDelete(options: SoftDeleteOptions): Promise<boolean> {
    let batchId: string
    try {
      ;({ batchId } = await options.run())
    } catch (error) {
      toast.error(`${options.label} konnte nicht gelöscht werden: ${message(error)}`)
      return false
    }
    void refreshTrashCount()
    await options.onDone?.()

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

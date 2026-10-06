import assert from 'node:assert/strict'
import { test } from './cases'
import { useSoftDelete } from '../../src/renderer/src/composables/useSoftDelete'
import { useToast } from '../../src/renderer/src/composables/useToast'
import { trashCount } from '../../src/renderer/src/composables/useTrashCount'

type RestoreResult = { restored: true } | { restored: false; reason: string }

async function withFakeApi(
  restore: (batchId: string) => Promise<RestoreResult>,
  body: (state: { trash: string[]; restored: string[] }) => Promise<void>
): Promise<void> {
  const state = { trash: [] as string[], restored: [] as string[] }
  const previous = (globalThis as { window?: unknown }).window
  ;(globalThis as { window?: unknown }).window = {
    api: {
      trash: {
        list: async () => state.trash.map((batchId) => ({ batchId })),
        restore: async (batchId: string) => {
          const result = await restore(batchId)
          if (result.restored) {
            state.restored.push(batchId)
            state.trash = state.trash.filter((id) => id !== batchId)
          }
          return result
        }
      }
    }
  }
  const toast = useToast()
  try {
    await body(state)
  } finally {
    for (const entry of [...toast.toasts.value]) toast.remove(entry.id)
    ;(globalThis as { window?: unknown }).window = previous
  }
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

test('useSoftDelete: deletes, offers undo, and the undo restores that batch', async () => {
  await withFakeApi(
    async () => ({ restored: true }),
    async (state) => {
      const toast = useToast()
      const calls: string[] = []
      const { softDelete } = useSoftDelete()
      const ok = await softDelete({
        run: async () => {
          state.trash.push('batch-1')
          return { batchId: 'batch-1' }
        },
        label: 'Ausgabe',
        onDone: () => void calls.push('done'),
        onRestored: () => void calls.push('restored')
      })
      assert.equal(ok, true)
      await tick()
      assert.equal(trashCount.value, 1)
      const shown = toast.toasts.value.at(-1)
      assert.equal(shown?.message, 'Ausgabe gelöscht.')
      assert.equal(shown?.action?.label, 'Rückgängig')

      await toast.runAction(shown!.id)
      await tick()
      assert.deepEqual(state.restored, ['batch-1'])
      assert.equal(trashCount.value, 0)
      assert.deepEqual(calls, ['done', 'restored'])
      assert.equal(
        toast.toasts.value.some((entry) => entry.id === shown!.id),
        false
      )
    }
  )
})

test('useSoftDelete: a refused restore keeps the toast and shows the reason', async () => {
  await withFakeApi(
    async () => ({ restored: false, reason: 'Das Jahr 2025 ist abgeschlossen.' }),
    async () => {
      const toast = useToast()
      let restored = false
      const { softDelete } = useSoftDelete()
      await softDelete({
        run: async () => ({ batchId: 'batch-2' }),
        label: 'Rechnung',
        onRestored: () => {
          restored = true
        }
      })
      const shown = toast.toasts.value.at(-1)!
      await toast.runAction(shown.id)
      assert.equal(restored, false)
      assert.ok(toast.toasts.value.some((entry) => entry.id === shown.id))
      const error = toast.toasts.value.at(-1)
      assert.equal(error?.type, 'error')
      assert.equal(error?.message, 'Das Jahr 2025 ist abgeschlossen.')
    }
  )
})

test('useSoftDelete: a failed delete shows an error and skips onDone', async () => {
  await withFakeApi(
    async () => ({ restored: true }),
    async () => {
      const toast = useToast()
      let done = false
      const { softDelete } = useSoftDelete()
      const ok = await softDelete({
        run: async () => {
          throw new Error('Das Jahr ist abgeschlossen.')
        },
        label: 'Buchung',
        onDone: () => {
          done = true
        }
      })
      assert.equal(ok, false)
      assert.equal(done, false)
      const error = toast.toasts.value.at(-1)
      assert.equal(error?.type, 'error')
      assert.equal(
        error?.message,
        'Buchung konnte nicht gelöscht werden: Das Jahr ist abgeschlossen.'
      )
    }
  )
})

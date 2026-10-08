import { ref } from 'vue'
import { motionMs } from './useReducedMotion'

// Number of entries the Papierkorb lists (one per deletion batch), shown next to it in the sidebar.
export const trashCount = ref(0)

/** Goes up each time something lands in the Papierkorb; the sidebar bin gulps on it. */
export const trashPulse = ref(0)

/** The LedgerTable row key on its way to the bin; the table lets that row drop and fade. */
export const droppingKey = ref<string | number | null>(null)

export async function refreshTrashCount(): Promise<void> {
  try {
    trashCount.value = (await window.api.trash.list()).length
  } catch {
    // The count is a hint; a failed refresh keeps the last known value.
  }
}

/** Lets the row with this key drop toward the bin; resolves once it has (at once when reduced). */
export async function dropRow(key: string | number): Promise<void> {
  const ms = motionMs('--duration-travel')
  if (ms === 0) return
  droppingKey.value = key
  await new Promise((resolve) => setTimeout(resolve, ms))
}

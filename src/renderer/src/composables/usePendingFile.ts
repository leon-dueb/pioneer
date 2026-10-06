import { onMounted, shallowRef, watch } from 'vue'

// A PDF dropped on the sidebar, waiting for the editor it was routed to. Each editor takes only
// its own kind, so a drop meant for an expense never ends up in the income import.
export type PendingFileKind = 'expense' | 'income'

const pending = shallowRef<{ file: File; kind: PendingFileKind } | null>(null)

export function setPendingFile(file: File, kind: PendingFileKind): void {
  pending.value = { file, kind }
}

/** Returns the waiting file if it is of this kind, and clears it. */
export function takePendingFile(kind: PendingFileKind): File | null {
  if (!pending.value || pending.value.kind !== kind) return null
  const { file } = pending.value
  pending.value = null
  return file
}

/** Hands the editor a dropped file on mount, and again if one is dropped while it is open. */
export function usePendingFile(kind: PendingFileKind, apply: (file: File) => void): void {
  const take = (): void => {
    const file = takePendingFile(kind)
    if (file) apply(file)
  }
  onMounted(take)
  watch(pending, take)
}

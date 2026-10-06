// A PDF dropped on the sidebar, waiting for the editor it was routed to. Each editor takes only
// its own kind, so a drop meant for an expense never ends up in the income import.
export type PendingFileKind = 'expense' | 'income'

let pending: { file: File; kind: PendingFileKind } | null = null

export function setPendingFile(file: File, kind: PendingFileKind): void {
  pending = { file, kind }
}

/** Returns the waiting file if it is of this kind, and clears it. */
export function takePendingFile(kind: PendingFileKind): File | null {
  if (!pending || pending.kind !== kind) return null
  const { file } = pending
  pending = null
  return file
}

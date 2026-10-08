import type { Transaction } from '../../../shared/types'

// What the expense editor hands the Ausgaben list on its way back: a newly captured receipt to
// print, or a receipt attached while editing, which only bumps its month's tray. One-shot: the
// list takes it on mount, so coming back later never plays it again.
export type PendingReceipt =
  | { kind: 'print'; expense: Transaction }
  | { kind: 'bump'; month: string }

let pending: PendingReceipt | null = null

export function setPendingReceipt(receipt: PendingReceipt): void {
  pending = receipt
}

/** Returns the waiting receipt, if any, and clears it. */
export function takePendingReceipt(): PendingReceipt | null {
  const receipt = pending
  pending = null
  return receipt
}

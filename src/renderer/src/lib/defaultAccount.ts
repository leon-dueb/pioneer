import type { AccountType, Settings } from '../../../shared/types'

/**
 * Default-of-type, else first-of-type, else the first account overall. Shared by every "quick"
 * one-click payment path (status pill, quick-edit, the editor's "Zahlung erfassen" default) that
 * doesn't ask the user to pick an account first.
 *
 * Previously duplicated verbatim in useTransactionStatusQuickEdit.ts and
 * TransactionDetailPanel.vue (Task 10 hoisted it here).
 */
export function resolveDefaultBusinessAccountType(accounts: Settings['accounts']): AccountType {
  const resolved =
    accounts.find((account) => account.type === 'business' && account.is_default) ||
    accounts.find((account) => account.type === 'business') ||
    accounts[0]
  return resolved?.type ?? 'business'
}

/** Async convenience wrapper around the pure resolver above for call sites that only have
 * `window.api` available, not an already-loaded accounts list. Falls back to 'business' if
 * settings can't be loaded at all. */
export async function resolveDefaultBusinessAccount(): Promise<AccountType> {
  try {
    const settings = await window.api.settings.get()
    return resolveDefaultBusinessAccountType(settings.accounts ?? [])
  } catch {
    return 'business'
  }
}

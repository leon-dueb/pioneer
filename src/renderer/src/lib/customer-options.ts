import type { Customer } from '../../../shared/types'

/**
 * The customers a document may be (re)assigned to: the active ones, A–Z, plus the document's
 * current customer even when archived, so editing an old invoice doesn't blank its customer.
 */
export function selectableCustomers(
  customers: readonly Customer[],
  currentId: number | null | undefined
): Customer[] {
  return customers
    .filter((customer) => customer.is_active !== 0 || customer.id === currentId)
    .sort((a, b) => a.name.localeCompare(b.name, 'de-CH'))
}

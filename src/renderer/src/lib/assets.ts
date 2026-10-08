// Pure helpers for the Anlagen view and its forms.
import type { Asset } from '../../../shared/types'

export type AssetListStatus = 'active' | 'retired'

/** Sold and disposed assets are both out of the books: "Ausgeschieden". */
export function assetListStatus(asset: Pick<Asset, 'status'>): AssetListStatus {
  return asset.status === 'active' ? 'active' : 'retired'
}

export const ASSET_STATUS_LABELS: Record<AssetListStatus, string> = {
  active: 'Aktiv',
  retired: 'Ausgeschieden'
}

function retiredBy(asset: Pick<Asset, 'status' | 'sold_at'>, year: number): boolean {
  return asset.status === 'sold' && !!asset.sold_at && Number(asset.sold_at.slice(0, 4)) <= year
}

/**
 * The book value on 31 December of `year`, given the main process's figure for that year. An asset
 * retired by then is out of the books (0); calculateDepreciation reports the value it left with
 * for the sale year instead.
 */
export function yearEndBookValue(
  asset: Pick<Asset, 'status' | 'sold_at' | 'purchase_date'> & { book_value: number },
  year: number
): number {
  // Not yet bought in that year: nothing on the books.
  if (Number(asset.purchase_date.slice(0, 4)) > year) return 0
  return retiredBy(asset, year) ? 0 : asset.book_value
}

/**
 * A CHF amount as people type it: "1200", "1'200.50", "1’200,5", "CHF 1200". Returns null for
 * anything else, including more than two decimals.
 */
export function parseChf(input: string | number | null | undefined): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null
  const compact = (input ?? '')
    .trim()
    .replace(/^chf\s*/i, '')
    .replace(/[\s'’]/g, '')
    .replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(compact)) return null
  return Number(compact)
}

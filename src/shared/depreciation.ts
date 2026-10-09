import type { Asset } from './types'

export interface AssetDepreciation {
  depreciableBase: number
  annualDepreciation: number
  priorTotal: number
  thisYear: number
  bookValue: number
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function parseYear(date: string): number {
  return Number.parseInt(date.slice(0, 4), 10)
}

export function calculateDepreciation(asset: Asset, year: number): AssetDepreciation {
  const purchaseYear = parseYear(asset.purchase_date)
  const soldYear = asset.sold_at ? parseYear(asset.sold_at) : null

  const depreciableBase = round2(asset.purchase_price * (asset.business_use_percent / 100))
  const annualDepreciation = round2(depreciableBase / asset.useful_life_years)

  if (year < purchaseYear) {
    return {
      depreciableBase,
      annualDepreciation,
      priorTotal: 0,
      thisYear: 0,
      bookValue: depreciableBase
    }
  }

  if (asset.status === 'sold' && soldYear && soldYear < year) {
    // Everything booked up to and including the sale year, which only gets half a year.
    const saleYear = calculateDepreciation(asset, soldYear)

    return {
      depreciableBase,
      annualDepreciation,
      priorTotal: round2(saleYear.priorTotal + saleYear.thisYear),
      thisYear: 0,
      bookValue: 0
    }
  }

  if (asset.status === 'sold' && soldYear === year) {
    const yearsBeforeSale = Math.max(0, soldYear - purchaseYear)
    const priorTotal = Math.min(annualDepreciation * yearsBeforeSale, depreciableBase)
    const remainingBase = Math.max(0, depreciableBase - priorTotal)
    const thisYear = Math.min(annualDepreciation / 2, remainingBase)

    return {
      depreciableBase: round2(depreciableBase),
      annualDepreciation: round2(annualDepreciation),
      priorTotal: round2(priorTotal),
      thisYear: round2(thisYear),
      bookValue: round2(Math.max(0, remainingBase - thisYear))
    }
  }

  const yearsElapsed = year - purchaseYear + 1
  const priorTotal = Math.min(annualDepreciation * (yearsElapsed - 1), depreciableBase)
  const thisYear = Math.min(annualDepreciation, Math.max(0, depreciableBase - priorTotal))
  const cumulative = Math.min(annualDepreciation * yearsElapsed, depreciableBase)
  const bookValue = Math.max(0, depreciableBase - cumulative)

  return {
    depreciableBase: round2(depreciableBase),
    annualDepreciation: round2(annualDepreciation),
    priorTotal: round2(priorTotal),
    thisYear: round2(thisYear),
    bookValue: round2(bookValue)
  }
}

/**
 * Whether the asset is still on the books at the end of `year`: bought in or before that year and
 * not retired by then. A sale only takes the asset off the books from its sale year onward, so a
 * later sale never changes an earlier (possibly finalised) year's net worth.
 */
export function isOnBooksAtYearEnd(
  asset: Pick<Asset, 'purchase_date' | 'status' | 'sold_at'>,
  year: number
): boolean {
  const purchaseYear = parseYear(asset.purchase_date)
  if (!(purchaseYear <= year)) return false
  if (asset.status === 'active') return true
  return asset.sold_at ? parseYear(asset.sold_at) > year : false
}

/** Sum of the book values at the end of `year` of the assets still on the books then. */
export function assetsBookValueAtYearEnd(assets: Asset[], year: number): number {
  return round2(
    assets
      .filter((asset) => isOnBooksAtYearEnd(asset, year))
      .reduce((sum, asset) => sum + calculateDepreciation(asset, year).bookValue, 0)
  )
}

export interface DepreciationScheduleRow {
  year: number
  depreciation: number
  /** Book value at the end of the year; in the sale year, the value the asset left with. */
  bookValue: number
}

/**
 * Year by year, exactly as calculateDepreciation books it: from the purchase year until the book
 * value reaches zero, or up to the sale year for a sold asset.
 */
export function depreciationSchedule(asset: Asset): DepreciationScheduleRow[] {
  const purchaseYear = parseYear(asset.purchase_date)
  if (!Number.isFinite(purchaseYear)) return []
  const soldYear = asset.status === 'sold' && asset.sold_at ? parseYear(asset.sold_at) : null

  // Rounding the annual amount can leave a few centimes for one extra year; the margin covers it.
  const lastYear = soldYear ?? purchaseYear + asset.useful_life_years + 1
  const rows: DepreciationScheduleRow[] = []
  for (let year = purchaseYear; year <= lastYear; year++) {
    const dep = calculateDepreciation(asset, year)
    if (dep.thisYear === 0) break
    rows.push({ year, depreciation: dep.thisYear, bookValue: dep.bookValue })
  }
  return rows
}

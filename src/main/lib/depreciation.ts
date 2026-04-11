import type { Asset } from '../../shared/types'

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
    const totalUntilSale = Math.min(
      annualDepreciation * (soldYear - purchaseYear + 1),
      depreciableBase
    )

    return {
      depreciableBase,
      annualDepreciation,
      priorTotal: round2(totalUntilSale),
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

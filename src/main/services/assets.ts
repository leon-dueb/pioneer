import type Database from 'better-sqlite3'
import type { Asset } from '../../shared/types'
import { assertYearsOpenFrom, yearOf } from './period-guards'

export type SaleAccount = { name: string; type: 'business' | 'private' }

export type AssetCreateInput = Omit<
  Asset,
  'id' | 'created_at' | 'deleted_at' | 'status' | 'sold_at' | 'sale_price' | 'transaction_id'
>

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** The fields calculateDepreciation reads: changing any of them changes every year's figures
 * from the purchase year onward. */
const DEPRECIATION_FIELDS = [
  'purchase_price',
  'purchase_date',
  'useful_life_years',
  'business_use_percent'
] as const

/** Retirement (status, sold_at, sale_price, transaction_id) is left to sellAsset, which books the
 * proceeds and checks the years; a plain update never touches it. */
const UPDATABLE_FIELDS = [...DEPRECIATION_FIELDS, 'name', 'description', 'file_path'] as const

function getAsset(db: Database.Database, id: number): Asset {
  const asset = db.prepare('SELECT * FROM assets WHERE id = ? AND deleted_at IS NULL').get(id) as
    | Asset
    | undefined
  if (!asset) throw new Error('Asset not found')
  return asset
}

function assertAssetFields(data: Partial<AssetCreateInput>): void {
  if (
    data.business_use_percent !== undefined &&
    (data.business_use_percent < 1 ||
      data.business_use_percent > 100 ||
      !Number.isInteger(data.business_use_percent))
  ) {
    throw new Error('Business use percent must be an integer between 1 and 100')
  }
  if (data.purchase_price !== undefined && data.purchase_price <= 0) {
    throw new Error('Purchase price must be positive')
  }
  if (
    data.useful_life_years !== undefined &&
    (data.useful_life_years < 1 || !Number.isInteger(data.useful_life_years))
  ) {
    throw new Error('Useful life years must be a positive integer')
  }
  if (data.purchase_date !== undefined && !ISO_DATE.test(data.purchase_date ?? '')) {
    throw new Error('Kaufdatum fehlt')
  }
}

/**
 * Records an asset bought on its purchase date. It depreciates in, and sits on the books of, the
 * purchase year and every year after, so all of them must be open.
 */
export function createAsset(db: Database.Database, data: AssetCreateInput): Asset {
  assertAssetFields(data)
  if (data.purchase_date === undefined) throw new Error('Kaufdatum fehlt')
  assertYearsOpenFrom(db, yearOf(data.purchase_date))

  const result = db
    .prepare(
      `INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years,
         business_use_percent, description, status)
       VALUES (@name, @purchase_price, @purchase_date, @useful_life_years,
         @business_use_percent, @description, 'active')`
    )
    .run({
      name: data.name.trim(),
      purchase_price: data.purchase_price,
      purchase_date: data.purchase_date,
      useful_life_years: data.useful_life_years,
      business_use_percent: data.business_use_percent,
      description: data.description ?? null
    })

  return getAsset(db, Number(result.lastInsertRowid))
}

/**
 * Edits an asset. A change to price, purchase date, useful life or business share recomputes the
 * depreciation of every year from the (earlier of the old and new) purchase year onward, so all
 * of those years must be open; name, description and receipt edits never touch the figures and
 * stay allowed in a closed year. A purchase date after the sale date is refused.
 */
export function updateAsset(db: Database.Database, id: number, data: Partial<Asset>): Asset {
  const run = db.transaction((): Asset => {
    const asset = getAsset(db, id)
    assertAssetFields(data)

    const fields = UPDATABLE_FIELDS.filter((field) => data[field] !== undefined)
    if (fields.length === 0) return asset

    const nextPurchaseDate = data.purchase_date ?? asset.purchase_date
    if (asset.sold_at && nextPurchaseDate > asset.sold_at) {
      throw new Error('Das Kaufdatum liegt nach dem Verkaufsdatum; wähle ein früheres')
    }

    const changesFigures = DEPRECIATION_FIELDS.some(
      (field) => data[field] !== undefined && data[field] !== asset[field]
    )
    if (changesFigures) {
      assertYearsOpenFrom(db, Math.min(yearOf(asset.purchase_date), yearOf(nextPurchaseDate)))
    }

    const values: Record<string, unknown> = { id }
    for (const field of fields) values[field] = data[field]
    db.prepare(
      `UPDATE assets SET ${fields.map((field) => `${field} = @${field}`).join(', ')} WHERE id = @id`
    ).run(values)

    return getAsset(db, id)
  })
  return run()
}

/**
 * Retires an asset on `date`: status 'sold', so depreciation books half a year in that year and
 * nothing after. A sale price above zero also books the proceeds as income (linked through
 * transaction_id); a price of zero (scrapped, given away) books nothing.
 */
export function sellAsset(
  db: Database.Database,
  id: number,
  date: string,
  price: number,
  resolveAccount: () => SaleAccount
): Asset {
  const run = db.transaction((): Asset => {
    const asset = db.prepare('SELECT * FROM assets WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Asset
      | undefined
    if (!asset) throw new Error('Anlage nicht gefunden')
    if (asset.status !== 'active') throw new Error('Diese Anlage ist bereits ausgeschieden')

    if (!date || !ISO_DATE.test(date)) throw new Error('Datum fehlt')
    if (date < asset.purchase_date) {
      throw new Error('Das Datum liegt vor dem Kaufdatum; wähle ein späteres')
    }
    if (!Number.isFinite(price) || price < 0) {
      throw new Error('Der Verkaufspreis darf nicht negativ sein')
    }

    // A sale books the half-year depreciation and the proceeds in the sale year and takes the
    // asset off the books for every year after it; earlier years keep their figures. So the sale
    // year and every later year must be open, while a closed purchase year doesn't matter.
    assertYearsOpenFrom(db, yearOf(date))

    // Only the business share was depreciated, so only the business share of the proceeds is
    // business income; the rest belongs to the private share of the asset.
    const businessProceeds = Math.round(price * asset.business_use_percent) / 100
    const description =
      asset.business_use_percent < 100
        ? `Verkauf: ${asset.name} (Geschäftsanteil ${asset.business_use_percent} %)`
        : `Verkauf: ${asset.name}`

    let transactionId: number | null = null
    if (businessProceeds > 0) {
      const account = resolveAccount()
      const result = db
        .prepare(
          `INSERT INTO transactions
             (date, amount, type, business_use_percent, category_name, is_deductible,
              account_name, account_type, invoice_id, project_id, description, notes,
              file_path, ocr_raw)
           VALUES (?, ?, 'income', 100, NULL, 1, ?, ?, NULL, NULL, ?, NULL, NULL, NULL)`
        )
        .run(date, businessProceeds, account.name, account.type, description)
      transactionId = Number(result.lastInsertRowid)
    }

    db.prepare(
      `UPDATE assets SET status = 'sold', sold_at = ?, sale_price = ?, transaction_id = ?
       WHERE id = ?`
    ).run(date, price, transactionId, id)

    return db.prepare('SELECT * FROM assets WHERE id = ?').get(id) as Asset
  })
  return run()
}

import type Database from 'better-sqlite3'
import type { Asset } from '../../shared/types'
import { assertYearsOpenFrom, yearOf } from './period-guards'

export type SaleAccount = { name: string; type: 'business' | 'private' }

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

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

    let transactionId: number | null = null
    if (price > 0) {
      const account = resolveAccount()
      const result = db
        .prepare(
          `INSERT INTO transactions
             (date, amount, type, business_use_percent, category_name, is_deductible,
              account_name, account_type, invoice_id, project_id, description, notes,
              file_path, ocr_raw)
           VALUES (?, ?, 'income', 100, NULL, 1, ?, ?, NULL, NULL, ?, NULL, NULL, NULL)`
        )
        .run(date, price, account.name, account.type, `Verkauf: ${asset.name}`)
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

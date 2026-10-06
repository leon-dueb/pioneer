import { ipcMain, shell } from 'electron'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { getDB } from '../db'
import { calculateDepreciation } from '../../shared/depreciation'
import { getSettingsStore, getAccountingFolder } from '../stores'
import { assertPathWithin, assertSafeFilename } from '../lib/path-safety'
import { assertYear } from '../lib/validation'
import { createTrashService } from '../services/trash'
import { assertYearOpen, yearOf } from '../services/period-guards'
import type { Asset, AssetWithDepreciation } from '../../shared/types'

type AssetCreateInput = Omit<
  Asset,
  'id' | 'created_at' | 'deleted_at' | 'status' | 'sold_at' | 'sale_price' | 'transaction_id'
>

function getAssetOrThrow(id: number): Asset {
  const db = getDB()
  const asset = db.prepare('SELECT * FROM assets WHERE id = ? AND deleted_at IS NULL').get(id) as
    | Asset
    | undefined

  if (!asset) {
    throw new Error('Asset not found')
  }

  return asset
}

function getSettingsDefaultAccount(): { name: string; type: 'business' | 'private' } {
  const store = getSettingsStore()
  const accounts = (store.get('accounts', []) || []) as Array<{
    name: string
    type: 'business' | 'private'
    is_default?: boolean
  }>
  const defaultAccount = accounts.find((acc) => acc.is_default)

  if (!defaultAccount) {
    throw new Error('No default account configured in settings')
  }

  return {
    name: defaultAccount.name,
    type: defaultAccount.type
  }
}

export function registerAssetHandlers(): void {
  const toComputedAsset = (asset: Asset, year: number): AssetWithDepreciation => {
    const dep = calculateDepreciation(asset, year)

    return {
      ...asset,
      depreciable_base: dep.depreciableBase,
      annual_depreciation: dep.annualDepreciation,
      prior_total: dep.priorTotal,
      this_year_depreciation: dep.thisYear,
      book_value: dep.bookValue
    }
  }

  /**
   * List all non-deleted assets (no year filter, as assets span multiple years)
   */
  ipcMain.handle('assets:list', () => {
    const db = getDB()
    const settings = getSettingsStore()
    const activeYear = settings.get('app.active_year', new Date().getFullYear())

    const rows = db
      .prepare('SELECT * FROM assets WHERE deleted_at IS NULL ORDER BY purchase_date DESC')
      .all() as Asset[]

    return rows.map((asset) => toComputedAsset(asset, activeYear))
  })

  /**
   * Get a single asset by ID
   */
  ipcMain.handle('assets:get', (_event, id: number) => {
    const settings = getSettingsStore()
    const activeYear = settings.get('app.active_year', new Date().getFullYear())
    return toComputedAsset(getAssetOrThrow(id), activeYear)
  })

  /**
   * Create a new asset
   * - Validates business_use_percent is 1-100
   * - Defaults status to 'active'
   */
  ipcMain.handle('assets:create', (_event, data: AssetCreateInput) => {
    const db = getDB()

    // Validate BUP range
    if (
      data.business_use_percent < 1 ||
      data.business_use_percent > 100 ||
      !Number.isInteger(data.business_use_percent)
    ) {
      throw new Error('Business use percent must be an integer between 1 and 100')
    }

    // Validate positive amount
    if (data.purchase_price <= 0) {
      throw new Error('Purchase price must be positive')
    }

    // Validate useful_life_years
    if (data.useful_life_years < 1 || !Number.isInteger(data.useful_life_years)) {
      throw new Error('Useful life years must be a positive integer')
    }

    const stmt = db.prepare(`
      INSERT INTO assets (
        name,
        purchase_price,
        purchase_date,
        useful_life_years,
        business_use_percent,
        description,
        status
      )
      VALUES (
        @name,
        @purchase_price,
        @purchase_date,
        @useful_life_years,
        @business_use_percent,
        @description,
        'active'
      )
    `)

    const result = stmt.run({
      name: data.name.trim(),
      purchase_price: data.purchase_price,
      purchase_date: data.purchase_date,
      useful_life_years: data.useful_life_years,
      business_use_percent: data.business_use_percent,
      description: data.description ?? null
    })

    return getAssetOrThrow(Number(result.lastInsertRowid))
  })

  /**
   * Update an asset's fields
   * - Validates BUP range if provided
   */
  ipcMain.handle('assets:update', (_event, id: number, data: Partial<Asset>) => {
    const db = getDB()
    const asset = getAssetOrThrow(id)

    // Validate BUP if updating
    if (data.business_use_percent !== undefined) {
      if (
        data.business_use_percent < 1 ||
        data.business_use_percent > 100 ||
        !Number.isInteger(data.business_use_percent)
      ) {
        throw new Error('Business use percent must be an integer between 1 and 100')
      }
    }

    // Validate positive amount if updating purchase_price
    if (data.purchase_price !== undefined && data.purchase_price <= 0) {
      throw new Error('Purchase price must be positive')
    }

    // Validate useful_life_years if updating
    if (data.useful_life_years !== undefined) {
      if (data.useful_life_years < 1 || !Number.isInteger(data.useful_life_years)) {
        throw new Error('Useful life years must be a positive integer')
      }
    }

    // Build dynamic update query
    const mutableFields = [
      'name',
      'purchase_price',
      'purchase_date',
      'useful_life_years',
      'business_use_percent',
      'description',
      'file_path',
      'status',
      'sold_at',
      'sale_price',
      'transaction_id'
    ] as const

    const fieldsToUpdate = mutableFields.filter((field) => data[field] !== undefined)

    if (fieldsToUpdate.length === 0) {
      return asset
    }

    const setClause = fieldsToUpdate.map((field) => `${field} = @${field}`).join(', ')
    const updateData: Record<string, unknown> = { id }

    fieldsToUpdate.forEach((field) => {
      updateData[field] = data[field]
    })

    db.prepare(`UPDATE assets SET ${setClause} WHERE id = @id`).run(updateData)

    return getAssetOrThrow(id)
  })

  /**
   * Soft-delete an asset (set deleted_at timestamp)
   */
  ipcMain.handle('assets:softDelete', (_event, id: number) => {
    const folder = getAccountingFolder()
    if (!folder) throw new Error('No accounting folder configured')
    return createTrashService({ db: getDB(), folder }).deleteAsset(id)
  })

  /**
   * Mark an asset as sold
   * - Updates asset: status='sold', sold_at=date, sale_price=price
   * - Auto-creates income transaction for the sale price
   * - Links transaction_id back to asset
   */
  ipcMain.handle('assets:sell', (_event, id: number, date: string, price: number) => {
    const db = getDB()

    const sellTx = db.transaction(() => {
      const asset = getAssetOrThrow(id)

      // Validate date and price
      if (!date) {
        throw new Error('Sale date is required')
      }

      if (price < 0) {
        throw new Error('Sale price cannot be negative')
      }

      // A sale changes both the sale year's cash effect and the asset's own depreciation
      // history back to its purchase year — both must be open.
      assertYearOpen(db, yearOf(date))
      assertYearOpen(db, yearOf(asset.purchase_date))

      // Get default account for transaction
      const defaultAccount = getSettingsDefaultAccount()
      // Create income transaction for the sale
      const txStmt = db.prepare(`
        INSERT INTO transactions (
          date,
          amount,
          type,
          business_use_percent,
          category_name,
          is_deductible,
          account_name,
          account_type,
          invoice_id,
          project_id,
          description,
          notes,
          file_path,
          ocr_raw
        )
        VALUES (
          @date,
          @amount,
          'income',
          100,
          NULL,
          1,
          @account_name,
          @account_type,
          NULL,
          NULL,
          @description,
          NULL,
          NULL,
          NULL
        )
      `)

      const txResult = txStmt.run({
        date,
        amount: price,
        account_name: defaultAccount.name,
        account_type: defaultAccount.type,
        description: `Verkauf: ${asset.name}`
      })

      const transactionId = Number(txResult.lastInsertRowid)

      // Update asset
      db.prepare(
        `
        UPDATE assets
        SET status = 'sold',
            sold_at = ?,
            sale_price = ?,
            transaction_id = ?
        WHERE id = ?
      `
      ).run(date, price, transactionId, id)

      return getAssetOrThrow(id)
    })

    return sellTx()
  })

  /**
   * Save a file (base64) to {accountingFolder}/{year}/AST/{formatStr}
   * Returns the posix-relative path for DB storage.
   */
  ipcMain.handle('assets:saveFile', (_event, base64: string, year: number, formatStr: string) => {
    assertYear(year)
    assertSafeFilename(formatStr)

    const accountingFolder = getAccountingFolder()
    if (!accountingFolder) throw new Error('No accounting folder configured')

    const dir = path.join(accountingFolder, year.toString(), 'AST')
    mkdirSync(dir, { recursive: true })

    const dest = path.join(dir, formatStr)
    assertPathWithin(accountingFolder, dest)

    const data = Buffer.from(base64, 'base64')
    writeFileSync(dest, data)

    return path.posix.join(year.toString(), 'AST', formatStr)
  })

  /**
   * Open an asset file in Finder/Explorer.
   */
  ipcMain.handle('assets:openFile', (_event, relativePath: string) => {
    const accountingFolder = getAccountingFolder()
    if (!accountingFolder) throw new Error('No accounting folder configured')

    const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
    assertPathWithin(accountingFolder, absolutePath)

    if (!existsSync(absolutePath)) {
      throw new Error('File not found on disk')
    }

    shell.showItemInFolder(absolutePath)
  })
}

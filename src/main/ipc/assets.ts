import { ipcMain, shell } from 'electron'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { getDB } from '../db'
import { calculateDepreciation } from '../../shared/depreciation'
import { getSettingsStore, getAccountingFolder } from '../stores'
import { assertPathWithin, assertSafeFilename } from '../lib/path-safety'
import { assertYear } from '../lib/validation'
import { createTrashService } from '../services/trash'
import { createAsset, sellAsset, updateAsset, type AssetCreateInput } from '../services/assets'
import type { Asset, AssetWithDepreciation } from '../../shared/types'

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
    throw new Error('Kein Standardkonto festgelegt; lege es unter Einstellungen → Konten fest')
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
   * Create a new asset (status 'active'); refused when a year from its purchase year on is closed.
   */
  ipcMain.handle('assets:create', (_event, data: AssetCreateInput) => createAsset(getDB(), data))

  /**
   * Update an asset's own fields; figure-changing edits need every year from the purchase on open.
   */
  ipcMain.handle('assets:update', (_event, id: number, data: Partial<Asset>) =>
    updateAsset(getDB(), id, data)
  )

  /**
   * Soft-delete an asset (set deleted_at timestamp)
   */
  ipcMain.handle('assets:softDelete', (_event, id: number) => {
    const folder = getAccountingFolder()
    if (!folder) throw new Error('No accounting folder configured')
    return createTrashService({ db: getDB(), folder }).deleteAsset(id)
  })

  /**
   * Retire an asset (sold, scrapped or given away); a price above zero books the proceeds.
   */
  ipcMain.handle('assets:sell', (_event, id: number, date: string, price: number) =>
    sellAsset(getDB(), id, date, price, getSettingsDefaultAccount)
  )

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

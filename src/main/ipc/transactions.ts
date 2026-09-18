import { dialog, ipcMain, shell } from 'electron'
import { getDB } from '../db'
import { getAccountingFolder, getSettingsStore, getCategoriesStore } from '../stores'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Transaction, YearListQuery, YearListResult } from '../../shared/types'
import type { PaymentInput, SaveExpenseInput, TransactionCreateInput } from '../../shared/contracts'
import { assertPathWithin, assertSafeFilename, assertSafeRelativePath } from '../lib/path-safety'
import { assertYear, assertPositiveAmount, assertBUP, assertIsoDate } from '../lib/validation'
import { buildTransactionCreateRow } from '../lib/transaction-write'
import { createExpenseService } from '../services/expenses'

function expenseService(): ReturnType<typeof createExpenseService> {
  const folder = getAccountingFolder()
  if (!folder) {
    throw new Error('No accounting folder configured')
  }
  return createExpenseService({
    db: getDB(),
    folder,
    accounts: () => getSettingsStore().store.accounts,
    // Categories live in their own per-folder store (see stores.ts), not on the settings store.
    categories: () => getCategoriesStore().store.categories
  })
}

function normalizePagination(input: YearListQuery): {
  year: number
  limit: number
  offset: number
} {
  assertYear(input.year)
  const rawLimit = Number.isFinite(input.limit) ? Number(input.limit) : 100
  const rawOffset = Number.isFinite(input.offset) ? Number(input.offset) : 0
  const limit = Math.min(Math.max(Math.trunc(rawLimit), 1), 500)
  const offset = Math.max(Math.trunc(rawOffset), 0)
  return { year: input.year, limit, offset }
}

const ALLOWED_RECEIPT_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'])
const MAX_RECEIPT_BYTES = 25 * 1024 * 1024

function nextReceiptNumber(year: number): number {
  const db = getDB()
  const rows = db
    .prepare(
      `
      SELECT file_path
      FROM transactions
      WHERE file_path LIKE ?
      ORDER BY file_path DESC
      LIMIT 50
    `
    )
    .all(`${year}/REC/REC-${year}-%`) as { file_path: string }[]

  let max = 0

  for (const row of rows) {
    const match = row.file_path.match(new RegExp(`REC-${year}-(\\d{3,})_`))
    if (!match) continue
    const candidate = Number.parseInt(match[1], 10)
    if (Number.isFinite(candidate) && candidate > max) {
      max = candidate
    }
  }

  return max + 1
}

export function registerTransactionHandlers(): void {
  ipcMain.handle('transactions:list', (_event, year: number) => {
    assertYear(year)
    const db = getDB()
    return db
      .prepare(
        `
      SELECT
        *,
        ROUND(amount * business_use_percent / 100.0, 2) as amount_effective
      FROM transactions
      WHERE date >= ? AND date < ?
        AND deleted_at IS NULL
      ORDER BY date DESC
    `
      )
      .all(`${year}-01-01`, `${year + 1}-01-01`)
  })

  ipcMain.handle(
    'transactions:listPaged',
    (_event, query: YearListQuery): YearListResult<Transaction> => {
      const { year, limit, offset } = normalizePagination(query)
      const db = getDB()

      const totalRow = db
        .prepare(
          `
        SELECT COUNT(*) as total
        FROM transactions
        WHERE date >= ? AND date < ?
          AND deleted_at IS NULL
      `
        )
        .get(`${year}-01-01`, `${year + 1}-01-01`) as { total: number }

      const items = db
        .prepare(
          `
      SELECT
        *,
        ROUND(amount * business_use_percent / 100.0, 2) as amount_effective
      FROM transactions
      WHERE date >= ? AND date < ?
        AND deleted_at IS NULL
      ORDER BY date DESC
      LIMIT ? OFFSET ?
    `
        )
        .all(`${year}-01-01`, `${year + 1}-01-01`, limit, offset) as Transaction[]

      return {
        items,
        total: totalRow.total,
        limit,
        offset
      }
    }
  )

  ipcMain.handle('transactions:get', (_event, id: number) => {
    const db = getDB()
    return (
      db.prepare('SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL').get(id) ?? null
    )
  })

  ipcMain.handle('transactions:create', (_event, data: TransactionCreateInput) => {
    assertPositiveAmount(data.amount)
    assertBUP(data.business_use_percent)
    assertIsoDate(data.date)
    if (data.payment_status === 'open') {
      throw new Error('Open is a display state, not a storable payment status')
    }
    const db = getDB()
    const stmt = db.prepare(`
      INSERT INTO transactions (date, amount, type, business_use_percent,
        category_name, is_deductible, account_name, account_type,
        description, notes, file_path, invoice_id, project_id, ocr_raw, payment_status, document_date)
      VALUES (@date, @amount, @type, @business_use_percent,
        @category_name, @is_deductible, @account_name, @account_type,
        @description, @notes, @file_path, @invoice_id, @project_id, @ocr_raw, @payment_status, @document_date)
    `)
    const info = stmt.run(buildTransactionCreateRow(data))

    // Return the created transaction
    return db.prepare('SELECT * FROM transactions WHERE id = ?').get(info.lastInsertRowid)
  })

  ipcMain.handle('transactions:update', (_event, id: number, data: Partial<Transaction>) => {
    const mutableFields = new Set([
      'date',
      'amount',
      'type',
      'business_use_percent',
      'category_name',
      'is_deductible',
      'account_name',
      'account_type',
      'invoice_id',
      'project_id',
      'description',
      'notes',
      'file_path',
      'ocr_raw',
      'payment_status'
    ])
    const keys = Object.keys(data).filter((k) => mutableFields.has(k))

    if (data.amount !== undefined) assertPositiveAmount(data.amount)
    if (data.business_use_percent !== undefined) assertBUP(data.business_use_percent)
    if (data.date !== undefined) assertIsoDate(data.date)
    if (
      data.payment_status !== undefined &&
      data.payment_status !== null &&
      !['paid', 'to_pay', 'overdue'].includes(data.payment_status)
    ) {
      throw new Error(`Invalid payment status: ${data.payment_status}`)
    }

    const db = getDB()

    // Retire the direct quick-status mutation specifically for the transition INTO 'paid': that
    // transition must capture a real payment date + account, which only transactions:recordPayment
    // does. Every other payment_status value/transition through this generic handler is unchanged.
    if (data.payment_status === 'paid') {
      const current = db
        .prepare('SELECT payment_status FROM transactions WHERE id = ? AND deleted_at IS NULL')
        .get(id) as { payment_status: string | null } | undefined
      if (current && current.payment_status !== 'paid') {
        throw new Error('Use transactions.recordPayment to mark an expense paid')
      }
    }

    if (keys.length === 0) return db.prepare('SELECT * FROM transactions WHERE id = ?').get(id)

    const setClause = keys.map((k) => `${k} = @${k}`).join(', ')

    const stmt = db.prepare(`
      UPDATE transactions
      SET ${setClause}
      WHERE id = @id
        AND deleted_at IS NULL
    `)

    const safeData = Object.fromEntries(keys.map((k) => [k, (data as Record<string, unknown>)[k]]))
    const result = stmt.run({ ...safeData, id })
    if (result.changes === 0) {
      throw new Error('Transaction not found or already deleted.')
    }

    return db.prepare('SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL').get(id)
  })

  ipcMain.handle('transactions:softDelete', (_event, id: number) => {
    const db = getDB()
    const softDeleteTx = db.transaction((transactionId: number) => {
      const existing = db
        .prepare(
          'SELECT id, invoice_id, file_path FROM transactions WHERE id = ? AND deleted_at IS NULL'
        )
        .get(transactionId) as
        | { id: number; invoice_id: number | null; file_path: string | null }
        | undefined

      if (!existing) {
        return
      }

      db.prepare(
        `
        UPDATE transactions
        SET deleted_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
      ).run(transactionId)

      // Receipt file is intentionally kept on disk after soft-delete.
      // Transactions are soft-deleted (recoverable), so permanently removing
      // the file would be unrecoverable. Files can be cleaned up manually.

      if (!existing.invoice_id) {
        return
      }

      const remainingPayments = db
        .prepare(
          `
          SELECT COALESCE(SUM(amount), 0) as total
          FROM transactions
          WHERE invoice_id = ?
            AND type = 'income'
            AND deleted_at IS NULL
        `
        )
        .get(existing.invoice_id) as { total: number }

      const invoice = db
        .prepare('SELECT total, status, deleted_at FROM invoices WHERE id = ?')
        .get(existing.invoice_id) as
        | { total: number; status: string; deleted_at: string | null }
        | undefined

      if (!invoice || invoice.deleted_at) {
        return
      }

      if (invoice.status === 'paid' && remainingPayments.total < invoice.total) {
        db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('sent', existing.invoice_id)
      }
    })

    softDeleteTx(id)
  })

  ipcMain.handle('transactions:getNextReceiptNumber', (_event, year: number) => {
    assertYear(year)
    return nextReceiptNumber(year)
  })

  ipcMain.handle(
    'transactions:pickAndSaveReceipt',
    async (_event, year: number, baseName: string) => {
      assertYear(year)
      assertSafeFilename(baseName)

      const accountingFolder = getAccountingFolder()
      if (!accountingFolder) throw new Error('No accounting folder configured')

      const result = await dialog.showOpenDialog({
        title: 'Beleg auswählen',
        properties: ['openFile'],
        filters: [
          { name: 'Belege', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'] },
          { name: 'Alle Dateien', extensions: ['*'] }
        ]
      })

      if (result.canceled || result.filePaths.length === 0) {
        return null
      }

      const originalPath = result.filePaths[0]
      const originalExt = path.extname(originalPath).toLowerCase()
      const allowedExt = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp'])
      if (!allowedExt.has(originalExt)) {
        throw new Error('Dateityp nicht unterstützt. Bitte PDF oder Bild auswählen.')
      }

      const stats = statSync(originalPath)
      if (!stats.isFile()) {
        throw new Error('Ungültige Datei.')
      }
      if (stats.size > MAX_RECEIPT_BYTES) {
        throw new Error('Datei ist zu groß für die Vorschau (max. 25 MB).')
      }

      const receiptsDir = path.join(accountingFolder, year.toString(), 'REC')
      mkdirSync(receiptsDir, { recursive: true })

      // Compose the final filename from the picked file's actual extension AFTER
      // the dialog resolves, then validate the composed result. Never validate a
      // template string containing a literal placeholder like "{ext}".
      const resolvedName = `${baseName}${originalExt}`
      assertSafeFilename(resolvedName)

      const newPath = path.join(receiptsDir, resolvedName)
      assertPathWithin(accountingFolder, newPath)
      if (existsSync(newPath)) {
        throw new Error('Belegdatei existiert bereits. Bitte Dateiname oder Belegnummer prüfen.')
      }
      copyFileSync(originalPath, newPath)

      // Always return posix path for db storage (year/REC/filename)
      return path.posix.join(year.toString(), 'REC', resolvedName)
    }
  )

  ipcMain.handle(
    'transactions:saveReceiptBuffer',
    async (_event, year: number, baseName: string, payload: { base64: string; ext: string }) => {
      assertYear(year)

      const ext = (payload.ext || '').replace(/^\./, '').toLowerCase()
      if (!ALLOWED_RECEIPT_EXTENSIONS.has(ext)) {
        throw new Error('Dateityp nicht unterstützt. Bitte PDF oder Bild auswählen.')
      }

      // Compose the final filename first, THEN validate it — the base name never
      // carries a literal "{ext}" placeholder here, but validating the resolved
      // name keeps this handler safe even if a caller passes an unsanitized ext.
      const resolvedName = `${baseName}.${ext}`
      assertSafeFilename(resolvedName)

      const buffer = Buffer.from(payload.base64, 'base64')
      if (buffer.byteLength > MAX_RECEIPT_BYTES) {
        throw new Error('Datei ist zu groß (max. 25 MB).')
      }

      const accountingFolder = getAccountingFolder()
      if (!accountingFolder) throw new Error('No accounting folder configured')

      const receiptsDir = path.join(accountingFolder, year.toString(), 'REC')
      mkdirSync(receiptsDir, { recursive: true })

      const newPath = path.join(receiptsDir, resolvedName)
      assertPathWithin(accountingFolder, newPath)
      if (existsSync(newPath)) {
        throw new Error('Belegdatei existiert bereits. Bitte Dateiname oder Belegnummer prüfen.')
      }

      writeFileSync(newPath, buffer)

      // Always return posix path for db storage (year/REC/filename)
      return path.posix.join(year.toString(), 'REC', resolvedName)
    }
  )

  ipcMain.handle('transactions:openReceipt', (_event, relativePath: string) => {
    try {
      const accountingFolder = getAccountingFolder()
      if (!accountingFolder) throw new Error('No accounting folder configured')

      assertSafeRelativePath(relativePath)
      const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
      assertPathWithin(accountingFolder, absolutePath)
      if (!existsSync(absolutePath)) {
        throw new Error('Receipt file was not found on disk')
      }

      shell.showItemInFolder(absolutePath)
      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { error: message }
    }
  })

  ipcMain.handle('transactions:getReceiptPreview', (_event, relativePath: string) => {
    try {
      const accountingFolder = getAccountingFolder()
      if (!accountingFolder) throw new Error('No accounting folder configured')

      assertSafeRelativePath(relativePath)
      const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
      assertPathWithin(accountingFolder, absolutePath)
      if (!existsSync(absolutePath)) {
        throw new Error('Receipt file was not found on disk')
      }

      const stats = statSync(absolutePath)
      const maxBytes = 25 * 1024 * 1024
      if (stats.size > maxBytes) {
        throw new Error('Receipt preview unavailable for large files (max 25 MB).')
      }

      const ext = path.extname(absolutePath).toLowerCase()
      const mimeMap: Record<string, string> = {
        '.pdf': 'application/pdf',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.webp': 'image/webp'
      }
      const mimeType = mimeMap[ext] ?? 'application/octet-stream'
      const base64 = readFileSync(absolutePath).toString('base64')
      return { dataUrl: `data:${mimeType};base64,${base64}`, mimeType }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { error: message }
    }
  })

  ipcMain.handle('transactions:saveExpense', (_event, input: SaveExpenseInput) => {
    return expenseService().saveExpense(input)
  })

  ipcMain.handle('transactions:recordPayment', (_event, id: number, input: PaymentInput) => {
    return expenseService().recordPayment(id, input)
  })

  ipcMain.handle('transactions:undoPayment', (_event, id: number) => {
    return expenseService().undoPayment(id)
  })
}

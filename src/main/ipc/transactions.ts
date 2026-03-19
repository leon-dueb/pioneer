import { ipcMain } from 'electron'
import { getDB } from '../db'
import { getAccountingFolder } from '../stores'
import { copyFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Transaction } from '../../shared/types'

export function registerTransactionHandlers(): void {
  ipcMain.handle('transactions:list', (_event, year: number) => {
    const db = getDB()
    return db
      .prepare(
        `
      SELECT 
        *, 
        ROUND(amount * business_use_percent / 100.0, 2) as amount_effective 
      FROM transactions
      WHERE strftime('%Y', date) = ?
        AND deleted_at IS NULL
      ORDER BY date DESC
    `
      )
      .all(year.toString())
  })

  ipcMain.handle(
    'transactions:create',
    (_event, data: Omit<Transaction, 'id' | 'created_at' | 'deleted_at'>) => {
      const db = getDB()
      const stmt = db.prepare(`
      INSERT INTO transactions (date, amount, type, business_use_percent,
        category_name, is_deductible, account_name, account_type,
        description, notes, file_path, invoice_id, project_id, ocr_raw)
      VALUES (@date, @amount, @type, @business_use_percent,
        @category_name, @is_deductible, @account_name, @account_type,
        @description, @notes, @file_path, @invoice_id, @project_id, @ocr_raw)
    `)
      const payload = {
        date: data.date,
        amount: data.amount,
        type: data.type,
        business_use_percent: data.business_use_percent,
        category_name: data.category_name ?? null,
        is_deductible: data.is_deductible ?? 1,
        account_name: data.account_name ?? null,
        account_type: data.account_type ?? null,
        description: data.description ?? null,
        notes: data.notes ?? null,
        file_path: data.file_path ?? null,
        invoice_id: data.invoice_id ?? null,
        project_id: data.project_id ?? null,
        ocr_raw: data.ocr_raw ?? null
      }

      const info = stmt.run(payload)

      // Return the created transaction
      return db.prepare('SELECT * FROM transactions WHERE id = ?').get(info.lastInsertRowid)
    }
  )

  ipcMain.handle('transactions:update', (_event, id: number, data: Partial<Transaction>) => {
    const db = getDB()

    // Build dynamic UPDATE query based on keys in data
    const excluded = new Set(['id', 'created_at', 'deleted_at', 'amount_effective'])
    const keys = Object.keys(data).filter((k) => !excluded.has(k))
    
    if (keys.length === 0) return db.prepare('SELECT * FROM transactions WHERE id = ?').get(id)

    const setClause = keys.map((k) => `${k} = @${k}`).join(', ')

    const stmt = db.prepare(`
      UPDATE transactions 
      SET ${setClause}
      WHERE id = @id
    `)

    stmt.run({ ...data, id })
    return db.prepare('SELECT * FROM transactions WHERE id = ?').get(id)
  })

  ipcMain.handle('transactions:softDelete', (_event, id: number) => {
    const db = getDB()
    const softDeleteTx = db.transaction((transactionId: number) => {
      const existing = db
        .prepare('SELECT id, invoice_id FROM transactions WHERE id = ? AND deleted_at IS NULL')
        .get(transactionId) as { id: number; invoice_id: number | null } | undefined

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
        .get(existing.invoice_id) as { total: number; status: string; deleted_at: string | null } | undefined

      if (!invoice || invoice.deleted_at) {
        return
      }

      if (invoice.status === 'paid' && remainingPayments.total < invoice.total) {
        db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('sent', existing.invoice_id)
      }
    })

    softDeleteTx(id)
  })

  ipcMain.handle(
    'transactions:saveReceipt',
    (_event, originalPath: string, year: number, formatStr: string) => {
      const accountingFolder = getAccountingFolder()
      if (!accountingFolder) throw new Error('No accounting folder configured')

      const receiptsDir = path.join(accountingFolder, year.toString(), 'Receipts')
      mkdirSync(receiptsDir, { recursive: true })

      const newPath = path.join(receiptsDir, formatStr)
      copyFileSync(originalPath, newPath)

      // Always return posix path for db storage (year/Receipts/filename)
      return path.posix.join(year.toString(), 'Receipts', formatStr)
    }
  )
}

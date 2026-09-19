import { ipcMain } from 'electron'
import type Database from 'better-sqlite3'
import { getDB } from '../db'
import type { InvoiceItem } from '../../shared/types'
import { assertPositiveAmount } from '../lib/validation'
import { recalculateInvoiceTotal, bumpInvoiceContentRevision } from '../lib/invoice-utils'
import { assertYearOpen, yearOf } from '../services/period-guards'

function getInvoiceItemOrThrow(id: number): InvoiceItem {
  const db = getDB()
  const item = db
    .prepare('SELECT * FROM invoice_items WHERE id = ? AND deleted_at IS NULL')
    .get(id) as InvoiceItem | undefined

  if (!item) {
    throw new Error('Invoice item not found')
  }

  return item
}

/** Lines only ever belong to generated invoices; this legacy fragmented writer must not touch a
 * paid one, nor one whose year has since been closed. */
function assertInvoiceItemsEditable(db: Database.Database, invoiceId: number): void {
  const invoice = db.prepare('SELECT status, date FROM invoices WHERE id = ?').get(invoiceId) as
    | { status: string; date: string }
    | undefined
  if (invoice?.status === 'paid') {
    throw new Error('Items cannot be changed on paid invoices')
  }
  if (invoice) {
    assertYearOpen(db, yearOf(invoice.date))
  }
}

export function registerInvoiceItemHandlers(): void {
  ipcMain.handle('invoiceItems:list', (_event, invoiceId: number) => {
    const db = getDB()
    return db
      .prepare(
        `
        SELECT *
        FROM invoice_items
        WHERE invoice_id = ?
          AND deleted_at IS NULL
        ORDER BY id ASC
      `
      )
      .all(invoiceId) as InvoiceItem[]
  })

  ipcMain.handle('invoiceItems:get', (_event, id: number) => {
    const db = getDB()
    return db.prepare('SELECT * FROM invoice_items WHERE id = ? AND deleted_at IS NULL').get(id) as
      | InvoiceItem
      | undefined
  })

  ipcMain.handle(
    'invoiceItems:create',
    (_event, data: Omit<InvoiceItem, 'id' | 'created_at' | 'deleted_at'>) => {
      const db = getDB()
      const createTx = db.transaction(
        (payload: Omit<InvoiceItem, 'id' | 'created_at' | 'deleted_at'>) => {
          assertPositiveAmount(payload.quantity)
          assertPositiveAmount(payload.unit_price)
          assertInvoiceItemsEditable(db, payload.invoice_id)

          const stmt = db.prepare(`
          INSERT INTO invoice_items (invoice_id, description, quantity, unit, unit_price)
          VALUES (@invoice_id, @description, @quantity, @unit, @unit_price)
        `)

          const result = stmt.run({
            invoice_id: payload.invoice_id,
            description: payload.description,
            quantity: payload.quantity,
            unit: payload.unit ?? null,
            unit_price: payload.unit_price
          })

          recalculateInvoiceTotal(db, payload.invoice_id)
          bumpInvoiceContentRevision(db, payload.invoice_id)

          return db
            .prepare('SELECT * FROM invoice_items WHERE id = ?')
            .get(result.lastInsertRowid) as InvoiceItem
        }
      )

      return createTx(data)
    }
  )

  ipcMain.handle('invoiceItems:update', (_event, id: number, data: Partial<InvoiceItem>) => {
    const mutableFields = new Set(['invoice_id', 'description', 'quantity', 'unit', 'unit_price'])
    const db = getDB()
    const existing = getInvoiceItemOrThrow(id)

    if (data.quantity !== undefined) assertPositiveAmount(data.quantity)
    if (data.unit_price !== undefined) assertPositiveAmount(data.unit_price)

    const keys = Object.keys(data).filter((key) => mutableFields.has(key))

    if (keys.length === 0) {
      return existing
    }

    const safeData = Object.fromEntries(keys.map((k) => [k, (data as Record<string, unknown>)[k]]))
    const updateTx = db.transaction(() => {
      assertInvoiceItemsEditable(db, existing.invoice_id)

      const stmt = db.prepare(`
        UPDATE invoice_items
        SET ${keys.map((key) => `${key} = @${key}`).join(', ')}
        WHERE id = @id
      `)

      stmt.run({ ...safeData, id })
      recalculateInvoiceTotal(db, existing.invoice_id)
      bumpInvoiceContentRevision(db, existing.invoice_id)
      return getInvoiceItemOrThrow(id)
    })

    return updateTx()
  })

  ipcMain.handle('invoiceItems:softDelete', (_event, id: number) => {
    const db = getDB()
    const existing = getInvoiceItemOrThrow(id)
    assertInvoiceItemsEditable(db, existing.invoice_id)

    const deleteTx = db.transaction(() => {
      db.prepare(
        `
        UPDATE invoice_items
        SET deleted_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
      ).run(id)

      recalculateInvoiceTotal(db, existing.invoice_id)
      bumpInvoiceContentRevision(db, existing.invoice_id)
    })

    deleteTx()
  })
}

import { ipcMain, shell } from 'electron'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { getDB } from '../db'
import type {
  AccountType,
  Invoice,
  InvoiceStatus,
  Transaction,
  YearListQuery,
  YearListResult
} from '../../shared/types'
import type { InvoiceCreateInput, PaymentInput, SaveInvoiceInput } from '../../shared/contracts'
import { getAccountingFolder, getSettingsStore } from '../stores'
import { assertPathWithin, assertSafeRelativePath } from '../lib/path-safety'
import { assertYear, assertPositiveAmount, assertPaymentInput } from '../lib/validation'
import { validateLegacyInvoiceSource } from '../lib/invoice-write-validation'
import {
  recalculateInvoiceTotal,
  nextInvoiceNumber,
  extractInvoiceYear,
  assertInvoiceStatusTransition
} from '../lib/invoice-utils'
import { createInvoiceService } from '../services/invoices'

function isSqliteUniqueError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false
  }

  return 'code' in error && (error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE'
}

function invoiceService(): ReturnType<typeof createInvoiceService> {
  const folder = getAccountingFolder()
  if (!folder) {
    throw new Error('No accounting folder configured')
  }
  return createInvoiceService({
    db: getDB(),
    folder,
    company: () => getSettingsStore().store.company
  })
}

/** Mirrors PaymentDialog.vue's own account resolution so historical and new transactions share account_name. */
function resolveAccountForPayment(accountChoice: AccountType): { name: string; type: AccountType } {
  const accounts = getSettingsStore().store.accounts
  const ofType = accounts.filter((account) => account.type === accountChoice)
  const resolved = ofType.find((account) => account.is_default) ?? ofType[0]
  if (resolved) {
    return { name: resolved.name, type: accountChoice }
  }
  return {
    name: accountChoice === 'private' ? 'Privatkonto' : 'Geschäftskonto',
    type: accountChoice
  }
}

function getInvoiceOrThrow(id: number): Invoice {
  const db = getDB()
  const invoice = db
    .prepare('SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL')
    .get(id) as Invoice | undefined

  if (!invoice) {
    throw new Error('Invoice not found')
  }

  return invoice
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

export function registerInvoiceHandlers(): void {
  ipcMain.handle('invoices:list', (_event, year: number) => {
    assertYear(year)
    const db = getDB()
    return db
      .prepare(
        `
        SELECT *
        FROM invoices
        WHERE date >= ? AND date < ?
          AND deleted_at IS NULL
        ORDER BY date DESC, number DESC
      `
      )
      .all(`${year}-01-01`, `${year + 1}-01-01`) as Invoice[]
  })

  ipcMain.handle('invoices:get', (_event, id: number) => {
    const db = getDB()
    return db.prepare('SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Invoice
      | undefined
  })

  ipcMain.handle('invoices:listPaged', (_event, query: YearListQuery): YearListResult<Invoice> => {
    const { year, limit, offset } = normalizePagination(query)
    const db = getDB()

    const totalRow = db
      .prepare(
        `
        SELECT COUNT(*) as total
        FROM invoices
        WHERE date >= ? AND date < ?
          AND deleted_at IS NULL
      `
      )
      .get(`${year}-01-01`, `${year + 1}-01-01`) as { total: number }

    const items = db
      .prepare(
        `
        SELECT *
        FROM invoices
        WHERE date >= ? AND date < ?
          AND deleted_at IS NULL
        ORDER BY date DESC, number DESC
        LIMIT ? OFFSET ?
      `
      )
      .all(`${year}-01-01`, `${year + 1}-01-01`, limit, offset) as Invoice[]

    return {
      items,
      total: totalRow.total,
      limit,
      offset
    }
  })

  ipcMain.handle('invoices:create', (_event, data: InvoiceCreateInput) => {
    const db = getDB()

    const createTx = db.transaction((payload: InvoiceCreateInput) => {
      const source = validateLegacyInvoiceSource(payload.source)
      const requestedStatus = (payload.status ?? 'draft') as InvoiceStatus
      if (requestedStatus === 'paid') {
        throw new Error('New invoices cannot start in paid status')
      }

      const year = extractInvoiceYear(payload.date)
      let invoiceNumber = payload.number?.trim()

      if (!invoiceNumber) {
        invoiceNumber = nextInvoiceNumber(db, year)
      }

      const stmt = db.prepare(`
        INSERT INTO invoices (number, customer_id, date, due_date, status, total, currency, description, notes, pdf_path, project_id, source)
        VALUES (@number, @customer_id, @date, @due_date, @status, @total, @currency, @description, @notes, @pdf_path, @project_id, @source)
      `)

      const result = stmt.run({
        number: invoiceNumber,
        customer_id: payload.customer_id,
        date: payload.date,
        due_date: payload.due_date ?? null,
        status: requestedStatus,
        total: payload.total ?? 0,
        currency: payload.currency || 'CHF',
        description: payload.description ?? null,
        notes: payload.notes ?? null,
        pdf_path: payload.pdf_path ?? null,
        project_id: payload.project_id ?? null,
        source
      })

      return db
        .prepare('SELECT * FROM invoices WHERE id = ?')
        .get(result.lastInsertRowid) as Invoice
    })

    let tries = 0
    while (tries < 3) {
      try {
        return createTx(data)
      } catch (error: unknown) {
        if (isSqliteUniqueError(error) && !data.number) {
          tries += 1
          continue
        }
        throw error
      }
    }

    throw new Error('Failed to generate unique invoice number')
  })

  // Fields that change what the rendered PDF would show — any of these being written bumps
  // content_revision so Task 3's ensureCurrentPdf knows to regenerate, whether the edit came
  // through this legacy fragmented route or the new atomic invoices:save.
  const CONTENT_AFFECTING_FIELDS = new Set([
    'customer_id',
    'date',
    'due_date',
    'description',
    'notes',
    'project_id',
    'total'
  ])

  ipcMain.handle('invoices:update', (_event, id: number, data: Partial<Invoice>) => {
    const mutableFields = new Set([
      'number',
      'customer_id',
      'date',
      'due_date',
      'status',
      'total',
      'currency',
      'description',
      'notes',
      'pdf_path',
      'project_id',
      'source'
    ])
    const db = getDB()
    const existing = getInvoiceOrThrow(id)

    if (existing.status === 'paid') {
      throw new Error('Paid invoices are read-only')
    }

    if (data.status) {
      assertInvoiceStatusTransition(existing.status, data.status)
    }

    if (data.total !== undefined) assertPositiveAmount(data.total)
    if (data.source !== undefined) validateLegacyInvoiceSource(data.source)

    const keys = Object.keys(data).filter((key) => mutableFields.has(key))

    if (keys.length === 0) {
      return existing
    }

    const safeData = Object.fromEntries(keys.map((k) => [k, (data as Record<string, unknown>)[k]]))
    const touchesContent = keys.some((key) => CONTENT_AFFECTING_FIELDS.has(key))
    const stmt = db.prepare(`
      UPDATE invoices
      SET ${keys.map((key) => `${key} = @${key}`).join(', ')}${touchesContent ? ', content_revision = content_revision + 1' : ''}
      WHERE id = @id
    `)

    stmt.run({ ...safeData, id })

    return getInvoiceOrThrow(id)
  })

  ipcMain.handle('invoices:markSent', async (_event, id: number) => {
    return invoiceService().markSent(id)
  })

  ipcMain.handle('invoices:generatePdf', async (_event, id: number) => {
    const result = await invoiceService().documents.ensureCurrentPdf(id)
    return { pdf_path: result.relativePath }
  })

  // Refresh the PDF after a sent invoice's content changes (date, total, line
  // items, customer). Self-gating: drafts have no PDF yet and paid invoices are
  // read-only, so only 'sent' invoices regenerate — callers can invoke this
  // unconditionally after any edit without needing to know the status.
  ipcMain.handle('invoices:regenerateIfSent', async (_event, id: number) => {
    const invoice = getInvoiceOrThrow(id)
    if (invoice.status !== 'sent') {
      return { regenerated: false, pdf_path: invoice.pdf_path ?? null }
    }
    const wasStale =
      invoice.pdf_revision === null || invoice.pdf_revision < invoice.content_revision
    const result = await invoiceService().documents.ensureCurrentPdf(id)
    return { regenerated: wasStale, pdf_path: result.relativePath }
  })

  ipcMain.handle('invoices:openPdf', (_event, relativePath: string) => {
    try {
      const accountingFolder = getAccountingFolder()
      if (!accountingFolder) {
        throw new Error('No accounting folder configured')
      }

      assertSafeRelativePath(relativePath)
      const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
      assertPathWithin(accountingFolder, absolutePath)
      if (!existsSync(absolutePath)) {
        throw new Error('Invoice PDF file was not found on disk')
      }

      shell.showItemInFolder(absolutePath)
      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { error: message }
    }
  })

  ipcMain.handle('invoices:getPdfPreview', async (_event, id: number) => {
    try {
      const accountingFolder = getAccountingFolder()
      if (!accountingFolder) {
        throw new Error('No accounting folder configured')
      }
      const result = await invoiceService().documents.ensureCurrentPdf(id)
      const absolutePath = path.join(accountingFolder, ...result.relativePath.split('/'))
      const base64 = readFileSync(absolutePath).toString('base64')
      return { pdf_path: result.relativePath, dataUrl: `data:application/pdf;base64,${base64}` }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { error: message }
    }
  })

  ipcMain.handle('invoices:cancel', (_event, id: number) => {
    const db = getDB()
    const invoice = getInvoiceOrThrow(id)

    assertInvoiceStatusTransition(invoice.status, 'cancelled')

    db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('cancelled', id)
    return getInvoiceOrThrow(id)
  })

  ipcMain.handle('invoices:uncancel', (_event, id: number) => {
    return invoiceService().uncancel(id)
  })

  ipcMain.handle('invoices:save', (_event, input: SaveInvoiceInput) => {
    return invoiceService().saveInvoice(input)
  })

  ipcMain.handle('invoices:markPaid', (_event, id: number, payment: PaymentInput) => {
    assertPaymentInput(payment)
    const db = getDB()

    const markPaidTx = db.transaction(() => {
      const invoice = getInvoiceOrThrow(id)
      assertInvoiceStatusTransition(invoice.status, 'paid')

      // Generated invoices: the total is only ever trustworthy as the sum of their line items
      // (which is what will actually have been sent), so recompute it now. Imported invoices
      // have no invoice_items rows at all — recalculating would zero their total out — so the
      // reviewed document amount recorded at import time is used exactly as-is.
      const currentInvoice =
        invoice.source === 'generated'
          ? (recalculateInvoiceTotal(id), getInvoiceOrThrow(id))
          : invoice

      if (currentInvoice.total <= 0) {
        throw new Error('Betrag muss positiv sein')
      }

      const existingPayments = db
        .prepare(
          `
          SELECT COUNT(*) as count
          FROM transactions
          WHERE invoice_id = ?
            AND type = 'income'
            AND deleted_at IS NULL
        `
        )
        .get(id) as { count: number }

      if (existingPayments.count > 0) {
        throw new Error('Invoice already has a payment transaction')
      }

      const account = resolveAccountForPayment(payment.account)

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
          @invoice_id,
          @project_id,
          @description,
          @notes,
          NULL,
          NULL
        )
      `)

      const txResult = txStmt.run({
        date: payment.date,
        amount: currentInvoice.total,
        account_name: account.name,
        account_type: account.type,
        invoice_id: id,
        project_id: currentInvoice.project_id ?? null,
        description: currentInvoice.description || `Rechnung ${currentInvoice.number}`,
        notes: payment.notes ?? null
      })

      db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('paid', id)

      const updatedInvoice = getInvoiceOrThrow(id)
      const createdTransaction = db
        .prepare('SELECT * FROM transactions WHERE id = ?')
        .get(txResult.lastInsertRowid) as Transaction

      return {
        invoice: updatedInvoice,
        transaction: createdTransaction
      }
    })

    return markPaidTx()
  })

  ipcMain.handle('invoices:undoPayment', (_event, id: number) => {
    const db = getDB()

    const undoTx = db.transaction(() => {
      const invoice = getInvoiceOrThrow(id)
      if (invoice.status !== 'paid') {
        throw new Error('Only paid invoices can undo payment')
      }

      db.prepare(
        `
        UPDATE transactions
        SET deleted_at = CURRENT_TIMESTAMP
        WHERE invoice_id = ?
          AND type = 'income'
          AND deleted_at IS NULL
      `
      ).run(id)

      db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('sent', id)
      return getInvoiceOrThrow(id)
    })

    return undoTx()
  })

  ipcMain.handle('invoices:softDelete', (_event, id: number) => {
    const db = getDB()
    const invoice = getInvoiceOrThrow(id)

    if (invoice.status !== 'draft' && invoice.status !== 'cancelled') {
      throw new Error('Only draft or cancelled invoices can be deleted')
    }

    db.transaction(() => {
      db.prepare(
        'UPDATE time_entries SET billed_invoice_id = NULL WHERE billed_invoice_id = ?'
      ).run(id)
      db.prepare(
        'UPDATE invoice_items SET deleted_at = CURRENT_TIMESTAMP WHERE invoice_id = ?'
      ).run(id)
      db.prepare('UPDATE invoices SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(id)
    })()
  })
}

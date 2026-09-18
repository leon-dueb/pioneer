import { ipcMain, shell } from 'electron'
import { existsSync, readFileSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { getDB } from '../db'
import type {
  AccountType,
  Invoice,
  InvoiceItem,
  InvoiceSource,
  InvoiceStatus,
  Transaction,
  YearListQuery,
  YearListResult
} from '../../shared/types'
import type { Customer } from '../../shared/types'
import { generateInvoicePDF } from '../lib/qr-invoice'
import { getAccountingFolder, getSettingsStore } from '../stores'
import { assertPathWithin, assertSafeRelativePath } from '../lib/path-safety'
import { assertYear, assertPositiveAmount } from '../lib/validation'
import { validateLegacyInvoiceSource } from '../lib/invoice-write-validation'
import { recalculateInvoiceTotal } from '../lib/invoice-utils'

type InvoiceCreateInput = Omit<
  Invoice,
  | 'id'
  | 'number'
  | 'created_at'
  | 'deleted_at'
  | 'total'
  | 'source'
  | 'external_number'
  | 'file_sha256'
  | 'content_revision'
  | 'pdf_revision'
  | 'pdf_pending_path'
  | 'pdf_pending_revision'
> & {
  number?: string
  total?: number
  source?: InvoiceSource
}

type InvoicePaymentInput = {
  date: string
  amount: number
  account_name: string
  account_type: AccountType
  notes?: string | null
}

const allowedTransitions: Record<InvoiceStatus, InvoiceStatus[]> = {
  draft: ['sent', 'cancelled'],
  sent: ['paid', 'cancelled'],
  paid: [],
  cancelled: []
}

function isSqliteUniqueError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false
  }

  return 'code' in error && (error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE'
}

function assertStatusTransition(current: InvoiceStatus, next: InvoiceStatus): void {
  if (current === next) return
  if (!allowedTransitions[current].includes(next)) {
    throw new Error(`Invalid invoice status transition: ${current} -> ${next}`)
  }
}

function extractYear(dateString: string): number {
  const year = Number.parseInt(dateString.slice(0, 4), 10)
  if (!Number.isFinite(year)) {
    throw new Error('Invalid invoice date for number generation')
  }
  return year
}

function nextInvoiceNumber(year: number): string {
  const db = getDB()
  const row = db
    .prepare(
      `
      SELECT number
      FROM invoices
      WHERE number LIKE ?
      ORDER BY number DESC
      LIMIT 1
    `
    )
    .get(`INV-${year}-%`) as { number?: string } | undefined

  const currentSeq = row?.number ? Number.parseInt(row.number.slice(-3), 10) : 0
  const nextSeq = Number.isFinite(currentSeq) ? currentSeq + 1 : 1
  return `INV-${year}-${String(nextSeq).padStart(3, '0')}`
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

function normalizePagination(input: YearListQuery): { year: number; limit: number; offset: number } {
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

      const year = extractYear(payload.date)
      let invoiceNumber = payload.number?.trim()

      if (!invoiceNumber) {
        invoiceNumber = nextInvoiceNumber(year)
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
      assertStatusTransition(existing.status, data.status)
    }

    if (data.total !== undefined) assertPositiveAmount(data.total)
    if (data.source !== undefined) validateLegacyInvoiceSource(data.source)

    const keys = Object.keys(data).filter((key) => mutableFields.has(key))

    if (keys.length === 0) {
      return existing
    }

    const safeData = Object.fromEntries(keys.map((k) => [k, (data as Record<string, unknown>)[k]]))
    const stmt = db.prepare(`
      UPDATE invoices
      SET ${keys.map((key) => `${key} = @${key}`).join(', ')}
      WHERE id = @id
    `)

    stmt.run({ ...safeData, id })

    return getInvoiceOrThrow(id)
  })

  ipcMain.handle('invoices:markSent', async (_event, id: number) => {
    const db = getDB()
    const invoice = getInvoiceOrThrow(id)

    assertStatusTransition(invoice.status, 'sent')

    db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('sent', id)

    // Sending must not fail just because PDF generation data is incomplete.
    try {
      await generateInvoicePDFForHandler(id)
    } catch (error) {
      console.warn('Invoice sent without PDF generation:', error)
    }

    return getInvoiceOrThrow(id)
  })

  ipcMain.handle('invoices:generatePdf', async (_event, id: number) => {
    const pdfPath = await generateInvoicePDFForHandler(id)
    return {
      pdf_path: pdfPath
    }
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
    const pdfPath = await generateInvoicePDFForHandler(id)
    return { regenerated: true, pdf_path: pdfPath }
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
    let invoice = getInvoiceOrThrow(id)

    if (!invoice.pdf_path) {
      await generateInvoicePDFForHandler(id)
      invoice = getInvoiceOrThrow(id)
    }

    if (!invoice.pdf_path) {
      throw new Error('No PDF path available for preview')
    }

    const accountingFolder = getAccountingFolder()
    if (!accountingFolder) {
      throw new Error('No accounting folder configured')
    }

    try {
      assertSafeRelativePath(invoice.pdf_path)
      const absolutePath = path.join(accountingFolder, ...invoice.pdf_path.split('/'))
      assertPathWithin(accountingFolder, absolutePath)
      if (!existsSync(absolutePath)) {
        throw new Error('Invoice PDF file was not found on disk')
      }

      const base64 = readFileSync(absolutePath).toString('base64')
      return {
        pdf_path: invoice.pdf_path,
        dataUrl: `data:application/pdf;base64,${base64}`
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { error: message }
    }
  })

  ipcMain.handle('invoices:cancel', (_event, id: number) => {
    const db = getDB()
    const invoice = getInvoiceOrThrow(id)

    assertStatusTransition(invoice.status, 'cancelled')

    db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('cancelled', id)
    return getInvoiceOrThrow(id)
  })

  ipcMain.handle('invoices:markPaid', (_event, id: number, payment: InvoicePaymentInput) => {
    const db = getDB()

    const markPaidTx = db.transaction(() => {
      const invoice = getInvoiceOrThrow(id)
      assertStatusTransition(invoice.status, 'paid')

      recalculateInvoiceTotal(id)
      const currentInvoice = getInvoiceOrThrow(id)

      if (payment.amount <= 0) {
        throw new Error('Betrag muss positiv sein')
      }

      if (Math.abs(payment.amount - currentInvoice.total) > 0.01) {
        throw new Error('Zahlungsbetrag muss exakt dem Rechnungsbetrag entsprechen')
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
        amount: payment.amount,
        account_name: payment.account_name,
        account_type: payment.account_type,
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
      db.prepare('UPDATE time_entries SET billed_invoice_id = NULL WHERE billed_invoice_id = ?').run(id)
      db.prepare('UPDATE invoice_items SET deleted_at = CURRENT_TIMESTAMP WHERE invoice_id = ?').run(id)
      db.prepare('UPDATE invoices SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(id)
    })()
  })
}

/**
 * Delete a previous invoice PDF whose filename no longer matches the current
 * one (the name encodes number/customer/year, so those edits move the file and
 * leave the old one orphaned). Best-effort: never let cleanup fail a regen.
 */
function removeStalePdf(accountingFolder: string, relativePath: string): void {
  try {
    assertSafeRelativePath(relativePath)
    const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
    assertPathWithin(accountingFolder, absolutePath)
    if (existsSync(absolutePath)) {
      unlinkSync(absolutePath)
    }
  } catch {
    // Orphan left on disk; startup-maintenance surfaces it later.
  }
}

async function generateInvoicePDFForHandler(invoiceId: number): Promise<string> {
  const db = getDB()
  const invoice = getInvoiceOrThrow(invoiceId)
  const previousPdfPath = invoice.pdf_path

  const customer = db
    .prepare('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL')
    .get(invoice.customer_id) as Customer | undefined

  if (!customer) {
    throw new Error('Customer not found for invoice PDF generation')
  }

  const items = db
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

  const accountingFolder = getAccountingFolder()
  if (!accountingFolder) {
    throw new Error('No accounting folder configured')
  }

  const company = getSettingsStore().store.company

  const result = await generateInvoicePDF({
    invoice,
    customer,
    items,
    company,
    accountingFolder
  })

  db.prepare('UPDATE invoices SET pdf_path = ? WHERE id = ?').run(result.relativePath, invoiceId)

  if (previousPdfPath && previousPdfPath !== result.relativePath) {
    removeStalePdf(accountingFolder, previousPdfPath)
  }

  return result.relativePath
}

import { ipcMain } from 'electron'
import { getDB } from '../db'
import type { AccountType, Invoice, InvoiceStatus, Transaction } from '../../shared/types'

type InvoiceCreateInput = Omit<Invoice, 'id' | 'number' | 'created_at' | 'deleted_at' | 'total'> & {
  number?: string
  total?: number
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

function recalculateInvoiceTotal(invoiceId: number): number {
  const db = getDB()
  const row = db
    .prepare(
      `
      SELECT ROUND(COALESCE(SUM(quantity * unit_price), 0), 2) as total
      FROM invoice_items
      WHERE invoice_id = ?
        AND deleted_at IS NULL
    `
    )
    .get(invoiceId) as { total?: number } | undefined

  const total = row?.total ?? 0
  db.prepare('UPDATE invoices SET total = ? WHERE id = ?').run(total, invoiceId)
  return total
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

export function registerInvoiceHandlers(): void {
  ipcMain.handle('invoices:list', (_event, year: number) => {
    const db = getDB()
    return db
      .prepare(
        `
        SELECT *
        FROM invoices
        WHERE strftime('%Y', date) = ?
          AND deleted_at IS NULL
        ORDER BY date DESC, number DESC
      `
      )
      .all(year.toString()) as Invoice[]
  })

  ipcMain.handle('invoices:get', (_event, id: number) => {
    const db = getDB()
    return db
      .prepare('SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL')
      .get(id) as Invoice | undefined
  })

  ipcMain.handle('invoices:create', (_event, data: InvoiceCreateInput) => {
    const db = getDB()

    const createTx = db.transaction((payload: InvoiceCreateInput) => {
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
        INSERT INTO invoices (number, customer_id, date, due_date, status, total, currency, notes, pdf_path, project_id)
        VALUES (@number, @customer_id, @date, @due_date, @status, @total, @currency, @notes, @pdf_path, @project_id)
      `)

      const result = stmt.run({
        number: invoiceNumber,
        customer_id: payload.customer_id,
        date: payload.date,
        due_date: payload.due_date ?? null,
        status: requestedStatus,
        total: payload.total ?? 0,
        currency: payload.currency || 'CHF',
        notes: payload.notes ?? null,
        pdf_path: payload.pdf_path ?? null,
        project_id: payload.project_id ?? null
      })

      return db.prepare('SELECT * FROM invoices WHERE id = ?').get(result.lastInsertRowid) as Invoice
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
    const db = getDB()
    const existing = getInvoiceOrThrow(id)

    if (existing.status === 'paid') {
      throw new Error('Paid invoices are read-only')
    }

    if (data.status) {
      assertStatusTransition(existing.status, data.status)
    }

    const excluded = new Set(['id', 'created_at', 'deleted_at'])
    const keys = Object.keys(data).filter((key) => !excluded.has(key))

    if (keys.length === 0) {
      return existing
    }

    const stmt = db.prepare(`
      UPDATE invoices
      SET ${keys.map((key) => `${key} = @${key}`).join(', ')}
      WHERE id = @id
    `)

    stmt.run({
      ...data,
      id
    })

    return getInvoiceOrThrow(id)
  })

  ipcMain.handle('invoices:markSent', (_event, id: number) => {
    const db = getDB()
    const invoice = getInvoiceOrThrow(id)

    assertStatusTransition(invoice.status, 'sent')

    db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('sent', id)
    return getInvoiceOrThrow(id)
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

      if (payment.amount < currentInvoice.total) {
        throw new Error('Payment amount must be greater than or equal to invoice total')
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
        description: `Rechnung ${currentInvoice.number} bezahlt`,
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

    db.prepare(
      `
      UPDATE invoices
      SET deleted_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `
    ).run(id)
  })
}

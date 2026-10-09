import type Database from 'better-sqlite3'
import type { Customer, Invoice, Settings, Transaction } from '../../shared/types'
import type { PaymentInput, SaveInvoiceInput } from '../../shared/contracts'
import {
  validateSaveInvoiceInput,
  assertPositiveAmount,
  assertPaymentInput
} from '../lib/validation'
import {
  assertInvoiceStatusTransition,
  bumpInvoiceContentRevision,
  extractInvoiceYear,
  nextInvoiceNumber,
  recalculateInvoiceTotal,
  resolveAccountForPayment
} from '../lib/invoice-utils'
import { createDocumentService } from './documents'
import { assertYearOpen } from './period-guards'

export type InvoiceServiceDeps = {
  db: Database.Database
  folder: string
  company: Settings['company'] | (() => Settings['company'])
  accounts: Settings['accounts'] | (() => Settings['accounts'])
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function createInvoiceService(deps: InvoiceServiceDeps): {
  saveInvoice: (input: SaveInvoiceInput) => Invoice
  markSent: (id: number) => Promise<Invoice>
  cancel: (id: number) => Invoice
  uncancel: (id: number) => Invoice
  markPaid: (id: number, payment: PaymentInput) => { invoice: Invoice; transaction: Transaction }
  undoPayment: (id: number) => Invoice
  documents: ReturnType<typeof createDocumentService>
} {
  const { db } = deps
  const documents = createDocumentService(deps)

  function resolveAccounts(): Settings['accounts'] {
    return typeof deps.accounts === 'function' ? deps.accounts() : deps.accounts
  }

  function getInvoice(id: number): Invoice {
    const invoice = db
      .prepare('SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL')
      .get(id) as Invoice | undefined
    if (!invoice) {
      throw new Error('Invoice not found')
    }
    return invoice
  }

  function getCustomer(id: number): Customer {
    const customer = db
      .prepare('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL')
      .get(id) as Customer | undefined
    if (!customer) {
      throw new Error('Customer not found')
    }
    return customer
  }

  function saveInvoice(input: SaveInvoiceInput): Invoice {
    validateSaveInvoiceInput(input)

    const run = db.transaction((): Invoice => {
      getCustomer(input.customer_id)

      const total = round2(
        input.items.reduce((sum, line) => sum + round2(line.quantity * line.unit_price), 0)
      )
      assertPositiveAmount(total)

      let invoiceId: number

      if (input.id !== undefined) {
        const existing = getInvoice(input.id)
        if (existing.source !== 'generated') {
          throw new Error('Only generated invoices can be edited')
        }
        if (existing.status === 'paid') {
          throw new Error('Paid invoices are read-only')
        }
        if (existing.status === 'cancelled') {
          throw new Error('Cancelled invoices must be reopened before editing')
        }
        if (
          input.expectedRevision !== undefined &&
          input.expectedRevision !== existing.content_revision
        ) {
          throw new Error('This invoice was changed elsewhere; reload before saving again')
        }
        assertYearOpen(db, extractInvoiceYear(existing.date))
        assertYearOpen(db, extractInvoiceYear(input.date))

        invoiceId = existing.id
        db.prepare(
          `UPDATE invoices
           SET customer_id = ?, date = ?, due_date = ?, description = ?, notes = ?, project_id = ?, total = ?
           WHERE id = ?`
        ).run(
          input.customer_id,
          input.date,
          input.due_date,
          input.description,
          input.notes,
          input.project_id,
          total,
          invoiceId
        )
        bumpInvoiceContentRevision(db, invoiceId)

        const existingItems = db
          .prepare('SELECT id FROM invoice_items WHERE invoice_id = ? AND deleted_at IS NULL')
          .all(invoiceId) as Array<{ id: number }>
        const keepIds = new Set(
          input.items.filter((line) => line.id !== undefined).map((line) => line.id)
        )
        for (const item of existingItems) {
          if (!keepIds.has(item.id)) {
            db.prepare('UPDATE invoice_items SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(
              item.id
            )
          }
        }
        for (const line of input.items) {
          if (line.id !== undefined) {
            db.prepare(
              'UPDATE invoice_items SET description = ?, quantity = ?, unit = ?, unit_price = ? WHERE id = ?'
            ).run(line.description, line.quantity, line.unit, line.unit_price, line.id)
          } else {
            db.prepare(
              'INSERT INTO invoice_items (invoice_id, description, quantity, unit, unit_price) VALUES (?, ?, ?, ?, ?)'
            ).run(invoiceId, line.description, line.quantity, line.unit, line.unit_price)
          }
        }
      } else {
        const year = extractInvoiceYear(input.date)
        assertYearOpen(db, year)
        const number = nextInvoiceNumber(db, year)
        const result = db
          .prepare(
            `INSERT INTO invoices
               (number, customer_id, date, due_date, status, total, currency, description, notes, project_id, source, content_revision)
             VALUES (?, ?, ?, ?, 'draft', ?, 'CHF', ?, ?, ?, 'generated', 1)`
          )
          .run(
            number,
            input.customer_id,
            input.date,
            input.due_date,
            total,
            input.description,
            input.notes,
            input.project_id
          )
        invoiceId = result.lastInsertRowid as number

        for (const line of input.items) {
          db.prepare(
            'INSERT INTO invoice_items (invoice_id, description, quantity, unit, unit_price) VALUES (?, ?, ?, ?, ?)'
          ).run(invoiceId, line.description, line.quantity, line.unit, line.unit_price)
        }
      }

      if (input.timeEntryIds !== undefined) {
        const currentlyLinked = db
          .prepare('SELECT id FROM time_entries WHERE billed_invoice_id = ? AND deleted_at IS NULL')
          .all(invoiceId) as Array<{ id: number }>
        const desired = new Set(input.timeEntryIds)
        for (const linked of currentlyLinked) {
          if (!desired.has(linked.id)) {
            db.prepare('UPDATE time_entries SET billed_invoice_id = NULL WHERE id = ?').run(
              linked.id
            )
          }
        }
        for (const timeEntryId of input.timeEntryIds) {
          const entry = db
            .prepare(
              'SELECT billed_invoice_id FROM time_entries WHERE id = ? AND deleted_at IS NULL'
            )
            .get(timeEntryId) as { billed_invoice_id: number | null } | undefined
          if (!entry) {
            throw new Error(`Time entry ${timeEntryId} not found`)
          }
          if (entry.billed_invoice_id !== null && entry.billed_invoice_id !== invoiceId) {
            throw new Error(`Time entry ${timeEntryId} is already billed on another invoice`)
          }
          db.prepare('UPDATE time_entries SET billed_invoice_id = ? WHERE id = ?').run(
            invoiceId,
            timeEntryId
          )
        }
      }

      return getInvoice(invoiceId)
    })

    return run()
  }

  async function markSent(id: number): Promise<Invoice> {
    const invoice = getInvoice(id)
    assertInvoiceStatusTransition(invoice.status, 'sent')
    // A sent invoice counts as a receivable in its year's report, so the status of an invoice
    // dated in a closed year stays as it was finalised.
    assertYearOpen(db, extractInvoiceYear(invoice.date))

    // Generate (or confirm) the current PDF BEFORE the status flips, and let a failure — e.g.
    // incomplete QR company data — propagate as a visible, correctable error instead of the
    // invoice silently becoming "sent" with no PDF at all.
    await documents.ensureCurrentPdf(id)

    db.prepare("UPDATE invoices SET status = 'sent' WHERE id = ?").run(id)
    return getInvoice(id)
  }

  function cancel(id: number): Invoice {
    const invoice = getInvoice(id)
    assertInvoiceStatusTransition(invoice.status, 'cancelled')
    assertYearOpen(db, extractInvoiceYear(invoice.date))
    db.prepare("UPDATE invoices SET status = 'cancelled' WHERE id = ?").run(id)
    return getInvoice(id)
  }

  function uncancel(id: number): Invoice {
    const invoice = getInvoice(id)
    assertInvoiceStatusTransition(invoice.status, 'draft')
    assertYearOpen(db, extractInvoiceYear(invoice.date))
    db.prepare("UPDATE invoices SET status = 'draft' WHERE id = ?").run(id)
    return getInvoice(id)
  }

  function markPaid(
    id: number,
    payment: PaymentInput
  ): { invoice: Invoice; transaction: Transaction } {
    assertPaymentInput(payment)

    const run = db.transaction((): { invoice: Invoice; transaction: Transaction } => {
      const invoice = getInvoice(id)
      assertInvoiceStatusTransition(invoice.status, 'paid')
      // Only the payment's own year is guarded, matching expenses.ts's recordPayment: a closed
      // December invoice can still legitimately receive a January payment.
      assertYearOpen(db, extractInvoiceYear(payment.date))

      // Generated invoices: the total is only ever trustworthy as the sum of their line items
      // (what was actually sent), so recompute it now. Imported invoices have no invoice_items
      // rows at all — recalculating would zero their total out — so the reviewed document
      // amount recorded at import time is used exactly as-is.
      const currentInvoice =
        invoice.source === 'generated' ? (recalculateInvoiceTotal(db, id), getInvoice(id)) : invoice

      if (currentInvoice.total <= 0) {
        throw new Error('Betrag muss positiv sein')
      }

      const existingPayments = db
        .prepare(
          "SELECT COUNT(*) as count FROM transactions WHERE invoice_id = ? AND type = 'income' AND deleted_at IS NULL"
        )
        .get(id) as { count: number }
      if (existingPayments.count > 0) {
        throw new Error('Invoice already has a payment transaction')
      }

      const account = resolveAccountForPayment(resolveAccounts(), payment.account)

      const txResult = db
        .prepare(
          `INSERT INTO transactions
             (date, amount, type, business_use_percent, category_name, is_deductible, account_name, account_type, invoice_id, project_id, description, notes, file_path, ocr_raw)
           VALUES (?, ?, 'income', 100, NULL, 1, ?, ?, ?, ?, ?, ?, NULL, NULL)`
        )
        .run(
          payment.date,
          currentInvoice.total,
          account.name,
          account.type,
          id,
          currentInvoice.project_id ?? null,
          currentInvoice.description || `Rechnung ${currentInvoice.number}`,
          payment.notes ?? null
        )

      db.prepare("UPDATE invoices SET status = 'paid' WHERE id = ?").run(id)

      const createdTransaction = db
        .prepare('SELECT * FROM transactions WHERE id = ?')
        .get(txResult.lastInsertRowid) as Transaction

      return { invoice: getInvoice(id), transaction: createdTransaction }
    })

    return run()
  }

  function undoPayment(id: number): Invoice {
    const run = db.transaction((): Invoice => {
      const invoice = getInvoice(id)
      if (invoice.status !== 'paid') {
        throw new Error('Only paid invoices can undo payment')
      }
      const paymentRow = db
        .prepare(
          "SELECT date FROM transactions WHERE invoice_id = ? AND type = 'income' AND deleted_at IS NULL"
        )
        .get(id) as { date: string } | undefined
      if (paymentRow) {
        assertYearOpen(db, extractInvoiceYear(paymentRow.date))
      }

      db.prepare(
        "UPDATE transactions SET deleted_at = CURRENT_TIMESTAMP WHERE invoice_id = ? AND type = 'income' AND deleted_at IS NULL"
      ).run(id)
      db.prepare("UPDATE invoices SET status = 'sent' WHERE id = ?").run(id)
      return getInvoice(id)
    })

    return run()
  }

  return { saveInvoice, markSent, cancel, uncancel, markPaid, undoPayment, documents }
}

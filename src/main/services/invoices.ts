import type Database from 'better-sqlite3'
import type { Customer, Invoice, Settings } from '../../shared/types'
import type { SaveInvoiceInput } from '../../shared/contracts'
import { validateSaveInvoiceInput, assertPositiveAmount } from '../lib/validation'
import {
  assertInvoiceStatusTransition,
  bumpInvoiceContentRevision,
  extractInvoiceYear,
  nextInvoiceNumber
} from '../lib/invoice-utils'
import { createDocumentService } from './documents'

export type InvoiceServiceDeps = {
  db: Database.Database
  folder: string
  company: Settings['company'] | (() => Settings['company'])
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function createInvoiceService(deps: InvoiceServiceDeps): {
  saveInvoice: (input: SaveInvoiceInput) => Invoice
  markSent: (id: number) => Promise<Invoice>
  uncancel: (id: number) => Invoice
  documents: ReturnType<typeof createDocumentService>
} {
  const { db } = deps
  const documents = createDocumentService(deps)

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

    // Generate (or confirm) the current PDF BEFORE the status flips, and let a failure — e.g.
    // incomplete QR company data — propagate as a visible, correctable error instead of the
    // invoice silently becoming "sent" with no PDF at all.
    await documents.ensureCurrentPdf(id)

    db.prepare("UPDATE invoices SET status = 'sent' WHERE id = ?").run(id)
    return getInvoice(id)
  }

  function uncancel(id: number): Invoice {
    const invoice = getInvoice(id)
    assertInvoiceStatusTransition(invoice.status, 'draft')
    db.prepare("UPDATE invoices SET status = 'draft' WHERE id = ?").run(id)
    return getInvoice(id)
  }

  return { saveInvoice, markSent, uncancel, documents }
}

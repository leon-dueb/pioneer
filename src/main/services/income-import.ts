import type Database from 'better-sqlite3'
import { existsSync, mkdirSync, renameSync, copyFileSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Customer, Invoice, Settings } from '../../shared/types'
import type {
  ImportIncomeInput,
  ImportIncomeResult,
  UpdateImportedInvoiceInput
} from '../../shared/contracts'
import {
  validateImportIncomeInput,
  validateImportedInvoiceMetadata,
  assertPaymentInput
} from '../lib/validation'
import { assertPdfSignature, assertWithinSizeLimit, sha256Hex } from '../lib/pdf-file-validation'
import {
  extractInvoiceYear,
  nextInvoiceNumber,
  resolveAccountForPayment
} from '../lib/invoice-utils'
import { getRelativeInvoicePath } from '../lib/qr-invoice'
import { assertPathWithin, assertSafeRelativePath } from '../lib/path-safety'
import { assertYearOpen, yearOf } from './period-guards'

const MAX_IMPORT_PDF_BYTES = 25 * 1024 * 1024

export type IncomeImportServiceDeps = {
  db: Database.Database
  folder: string
  accounts: Settings['accounts'] | (() => Settings['accounts'])
}

export function createIncomeImportService(deps: IncomeImportServiceDeps): {
  importPdf: (input: ImportIncomeInput) => ImportIncomeResult
  replaceImportedPdf: (id: number, input: ImportIncomeInput) => Invoice
  updateImported: (id: number, input: UpdateImportedInvoiceInput) => Invoice
} {
  const { db, folder } = deps

  function resolveAccounts(): Settings['accounts'] {
    return typeof deps.accounts === 'function' ? deps.accounts() : deps.accounts
  }

  function absoluteOf(relativePath: string): string {
    assertSafeRelativePath(relativePath)
    const absolutePath = path.join(folder, ...relativePath.split('/'))
    assertPathWithin(folder, absolutePath)
    return absolutePath
  }

  function removeQuiet(absolutePath: string): void {
    try {
      if (existsSync(absolutePath)) unlinkSync(absolutePath)
    } catch {
      // Best-effort; nothing references this path, so a leftover here is inert clutter at worst.
    }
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

  function recordPaymentIfRequested(
    invoiceId: number,
    amount: number,
    description: string,
    payment: ImportIncomeInput['payment']
  ): void {
    if (!payment) return
    assertPaymentInput(payment)
    const account = resolveAccountForPayment(resolveAccounts(), payment.account)
    db.prepare(
      `INSERT INTO transactions
         (date, amount, type, business_use_percent, category_name, is_deductible, account_name, account_type, invoice_id, project_id, description, notes, file_path, ocr_raw)
       VALUES (?, ?, 'income', 100, NULL, 1, ?, ?, ?, NULL, ?, ?, NULL, NULL)`
    ).run(
      payment.date,
      amount,
      account.name,
      account.type,
      invoiceId,
      description,
      payment.notes ?? null
    )
    db.prepare("UPDATE invoices SET status = 'paid' WHERE id = ?").run(invoiceId)
  }

  function importPdf(input: ImportIncomeInput): ImportIncomeResult {
    validateImportIncomeInput(input)

    const bytes = Buffer.from(input.pdf.base64, 'base64')
    assertPdfSignature(bytes)
    assertWithinSizeLimit(bytes, MAX_IMPORT_PDF_BYTES)
    const hash = sha256Hex(bytes)

    // Stage first: if anything below fails, this is a harmless orphan under .app/pending/ that
    // startup reconciliation (Task 3) does not know about by name, but which never gets a DB
    // reference either — never presented as a real record. Written before any DB access so an
    // import that fails validation never touches the database at all.
    const pendingRelative = path.posix.join(
      '.app',
      'pending',
      'invoices',
      `import-${randomUUID()}.pdf`
    )
    const pendingAbsolute = path.join(folder, ...pendingRelative.split('/'))
    mkdirSync(path.dirname(pendingAbsolute), { recursive: true })
    writeFileSync(pendingAbsolute, bytes)

    try {
      const run = db.transaction((): ImportIncomeResult => {
        // Inside the same synchronous transaction as the insert: better-sqlite3 and every fs
        // call below are synchronous, so nothing else on this single JS thread can interleave
        // between this check and the insert — two rapid imports of the same file cannot both
        // pass it, unlike a check performed before the transaction opened.
        const duplicate = db
          .prepare('SELECT id, deleted_at FROM invoices WHERE file_sha256 = ?')
          .get(hash) as { id: number; deleted_at: string | null } | undefined
        if (duplicate) {
          return {
            kind: 'duplicate',
            invoiceId: duplicate.id,
            deleted: duplicate.deleted_at !== null
          }
        }

        const customer = getCustomer(input.customer_id)
        const year = extractInvoiceYear(input.date)
        const number = nextInvoiceNumber(db, year, 'IMP')
        const relativePath = getRelativeInvoicePath({ number, date: input.date }, customer.name)
        const finalAbsolute = path.join(folder, ...relativePath.split('/'))
        mkdirSync(path.dirname(finalAbsolute), { recursive: true })

        // Promote before the row exists: if the row insert that follows fails (e.g. a genuine
        // number collision), the transaction rolls back and the rename above simply never
        // happened — POSIX rename is atomic, so a throw here leaves the pending file exactly as
        // it was, no partial state either way.
        renameSync(pendingAbsolute, finalAbsolute)

        const result = db
          .prepare(
            `INSERT INTO invoices
               (number, customer_id, date, due_date, status, total, currency, description, external_number, pdf_path, source, file_sha256, content_revision)
             VALUES (?, ?, ?, ?, 'sent', ?, 'CHF', ?, ?, ?, 'imported', ?, 1)`
          )
          .run(
            number,
            input.customer_id,
            input.date,
            input.due_date,
            input.amount,
            input.description,
            input.external_number,
            relativePath,
            hash
          )
        const invoiceId = result.lastInsertRowid as number

        // Atomic with the row: an import that arrives already paid never exists in an
        // intermediate "open" state a concurrent read could observe.
        recordPaymentIfRequested(invoiceId, input.amount, input.description, input.payment)

        return { kind: 'created', invoice: getInvoice(invoiceId) }
      })

      return run()
    } finally {
      // No-op if the file was already renamed away (the success path); cleans up the staged
      // copy on a duplicate result or any thrown error.
      removeQuiet(pendingAbsolute)
    }
  }

  function replaceImportedPdf(id: number, input: ImportIncomeInput): Invoice {
    validateImportIncomeInput(input)

    const bytes = Buffer.from(input.pdf.base64, 'base64')
    assertPdfSignature(bytes)
    assertWithinSizeLimit(bytes, MAX_IMPORT_PDF_BYTES)
    const hash = sha256Hex(bytes)

    const pendingRelative = path.posix.join(
      '.app',
      'pending',
      'invoices',
      `import-${randomUUID()}.pdf`
    )
    const pendingAbsolute = path.join(folder, ...pendingRelative.split('/'))
    mkdirSync(path.dirname(pendingAbsolute), { recursive: true })
    writeFileSync(pendingAbsolute, bytes)

    try {
      let previousToRemove = null as string | null
      const run = db.transaction((): Invoice => {
        const existing = getInvoice(id)
        if (existing.source !== 'imported') {
          throw new Error('Nur importierte Rechnungen lassen sich so ersetzen.')
        }
        // Same rules as updateImported: the replacement rewrites amount, date and customer.
        if (existing.status === 'paid') {
          throw new Error(
            'Bezahlte Rechnungen sind schreibgeschützt. Mach zuerst die Zahlung rückgängig.'
          )
        }
        if (existing.status === 'cancelled') {
          throw new Error('Stornierte Rechnungen sind schreibgeschützt. Heb zuerst das Storno auf.')
        }
        assertYearOpen(db, yearOf(existing.date))
        assertYearOpen(db, yearOf(input.date))

        const customer = getCustomer(input.customer_id)
        const relativePath = getRelativeInvoicePath(
          { number: existing.number, date: input.date },
          customer.name
        )
        const finalAbsolute = path.join(folder, ...relativePath.split('/'))
        mkdirSync(path.dirname(finalAbsolute), { recursive: true })

        // "Replacement archives original bytes and never rewrites them through PDFKit": the
        // original stored PDF is never regenerated or re-encoded — only copied verbatim into
        // history — and the new bytes are stored exactly as received, same as a fresh import.
        if (existing.pdf_path) {
          const previousAbsolute = absoluteOf(existing.pdf_path)
          if (existsSync(previousAbsolute)) {
            const historyDir = path.join(folder, '.app', 'history', 'invoices', String(id))
            mkdirSync(historyDir, { recursive: true })
            copyFileSync(
              previousAbsolute,
              path.join(historyDir, `${existing.content_revision}_${Date.now()}.pdf`)
            )
            if (previousAbsolute !== finalAbsolute) previousToRemove = previousAbsolute
          }
        }

        db.prepare(
          `UPDATE invoices
             SET customer_id = ?, date = ?, due_date = ?, total = ?, description = ?, external_number = ?,
                 pdf_path = ?, file_sha256 = ?, content_revision = content_revision + 1
           WHERE id = ?`
        ).run(
          input.customer_id,
          input.date,
          input.due_date,
          input.amount,
          input.description,
          input.external_number,
          relativePath,
          hash,
          id
        )

        // Last, so a failed rename rolls the row back and the previous file is still in place.
        renameSync(pendingAbsolute, finalAbsolute)

        return getInvoice(id)
      })

      const invoice = run()
      // Only once the row points at the new file; a failed update keeps the previous one.
      if (previousToRemove) removeQuiet(previousToRemove)
      return invoice
    } finally {
      removeQuiet(pendingAbsolute)
    }
  }

  /**
   * Corrects what was typed in at import time (customer, dates, amount, description, the
   * invoice's own number). The stored PDF bytes stay untouched; the file only moves when the
   * customer or date change its deterministic path, the same way replaceImportedPdf files it.
   */
  function updateImported(id: number, input: UpdateImportedInvoiceInput): Invoice {
    validateImportedInvoiceMetadata(input)

    const run = db.transaction((): Invoice => {
      const existing = getInvoice(id)
      if (existing.source !== 'imported') {
        throw new Error('Nur importierte Rechnungen lassen sich so bearbeiten.')
      }
      if (existing.status === 'paid') {
        throw new Error(
          'Bezahlte Rechnungen sind schreibgeschützt. Mach zuerst die Zahlung rückgängig.'
        )
      }
      if (existing.status === 'cancelled') {
        throw new Error('Stornierte Rechnungen sind schreibgeschützt. Heb zuerst das Storno auf.')
      }
      assertYearOpen(db, yearOf(existing.date))
      assertYearOpen(db, yearOf(input.date))

      const customer = getCustomer(input.customer_id)
      let relativePath = existing.pdf_path
      let move: { from: string; to: string } | null = null
      if (existing.pdf_path) {
        const target = getRelativeInvoicePath(
          { number: existing.number, date: input.date },
          customer.name
        )
        const from = absoluteOf(existing.pdf_path)
        if (target !== existing.pdf_path && existsSync(from)) {
          relativePath = target
          move = { from, to: absoluteOf(target) }
        }
      }

      db.prepare(
        `UPDATE invoices
           SET customer_id = ?, date = ?, due_date = ?, total = ?, description = ?, external_number = ?,
               pdf_path = ?, content_revision = content_revision + 1
         WHERE id = ?`
      ).run(
        input.customer_id,
        input.date,
        input.due_date,
        input.amount,
        input.description,
        input.external_number,
        relativePath,
        id
      )

      // Last, so a failed rename rolls the row back and leaves the file where it was.
      if (move) {
        mkdirSync(path.dirname(move.to), { recursive: true })
        renameSync(move.from, move.to)
      }

      return getInvoice(id)
    })

    return run()
  }

  return { importPdf, replaceImportedPdf, updateImported }
}

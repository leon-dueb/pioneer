import type Database from 'better-sqlite3'
import { existsSync, mkdirSync, renameSync, copyFileSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import type { Invoice, InvoiceItem, Customer, Settings } from '../../shared/types'
import type { PdfResult } from '../../shared/contracts'
import { generateInvoicePDF, getRelativeInvoicePath } from '../lib/qr-invoice'
import { assertPathWithin, assertSafeRelativePath } from '../lib/path-safety'

export type DocumentServiceDeps = {
  db: Database.Database
  folder: string
  company: Settings['company'] | (() => Settings['company'])
  /**
   * Test-only: invoked synchronously right after PDF generation succeeds, before the
   * freshness re-check that guards promotion. Lets a test simulate "a faster, newer
   * generation already promoted while this one was writing" without real concurrency.
   */
  __testOnlyAfterGenerate?: () => void
}

/**
 * Owns "what is the current, shareable PDF for this invoice" — separate from the invoice
 * data itself (Task 4) and from OS-level open/copy/reveal actions (src/main/ipc/documents.ts).
 */
export function createDocumentService(deps: DocumentServiceDeps): {
  ensureCurrentPdf: (invoiceId: number) => Promise<PdfResult>
} {
  const { db, folder } = deps

  function resolveCompany(): Settings['company'] {
    return typeof deps.company === 'function' ? deps.company() : deps.company
  }

  function absoluteOf(relativePath: string): string {
    assertSafeRelativePath(relativePath)
    const absolutePath = path.join(folder, ...relativePath.split('/'))
    assertPathWithin(folder, absolutePath)
    return absolutePath
  }

  function getInvoice(invoiceId: number): Invoice {
    const invoice = db
      .prepare('SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL')
      .get(invoiceId) as Invoice | undefined
    if (!invoice) {
      throw new Error('Invoice not found')
    }
    return invoice
  }

  function getCustomer(customerId: number): Customer {
    const customer = db
      .prepare('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL')
      .get(customerId) as Customer | undefined
    if (!customer) {
      throw new Error('Customer not found for invoice PDF generation')
    }
    return customer
  }

  function getItems(invoiceId: number): InvoiceItem[] {
    return db
      .prepare(
        'SELECT * FROM invoice_items WHERE invoice_id = ? AND deleted_at IS NULL ORDER BY id ASC'
      )
      .all(invoiceId) as InvoiceItem[]
  }

  function clearPending(invoiceId: number): void {
    db.prepare(
      'UPDATE invoices SET pdf_pending_path = NULL, pdf_pending_revision = NULL WHERE id = ?'
    ).run(invoiceId)
  }

  /** Best-effort: a file the process failed to fully write or promote must never look current. */
  function removeQuiet(absolutePath: string): void {
    try {
      if (existsSync(absolutePath)) unlinkSync(absolutePath)
    } catch {
      // Orphan left on disk; startup reconciliation sweeps .app/pending on next launch.
    }
  }

  async function regenerate(invoice: Invoice): Promise<PdfResult> {
    const targetRevision = invoice.content_revision
    const customer = getCustomer(invoice.customer_id)
    const items = getItems(invoice.id)
    const company = resolveCompany()

    const relativePath = getRelativeInvoicePath(invoice, customer.name)
    const pendingRelative = path.posix.join(
      '.app',
      'pending',
      'invoices',
      `${invoice.id}-${targetRevision}-${Date.now()}.pdf`
    )
    const pendingAbsolute = path.join(folder, ...pendingRelative.split('/'))
    mkdirSync(path.dirname(pendingAbsolute), { recursive: true })

    // Durable record of intent before the async write: if the process dies before promotion,
    // startup reconciliation finds this and discards the (possibly incomplete) pending file
    // rather than ever treating it as current.
    db.prepare(
      'UPDATE invoices SET pdf_pending_path = ?, pdf_pending_revision = ? WHERE id = ?'
    ).run(pendingRelative, targetRevision, invoice.id)

    try {
      // No DB transaction spans this await — PDF generation is asynchronous and must not hold a lock.
      await generateInvoicePDF({
        invoice,
        customer,
        items,
        company,
        accountingFolder: folder,
        writeAbsolutePath: pendingAbsolute
      })
    } catch (error) {
      removeQuiet(pendingAbsolute)
      clearPending(invoice.id)
      throw error
    }

    deps.__testOnlyAfterGenerate?.()

    // Freshness re-check, synchronous from here to the final UPDATE (better-sqlite3 and every
    // fs call below are synchronous, so nothing else on this single JS thread can interleave):
    // if a newer generation already promoted while we were writing, our output is stale —
    // discard it and hand back what is actually current instead of clobbering it.
    const latest = getInvoice(invoice.id)
    if (latest.pdf_revision !== null && latest.pdf_revision >= targetRevision) {
      removeQuiet(pendingAbsolute)
      if (latest.pdf_pending_path === pendingRelative) {
        clearPending(invoice.id)
      }
      return { relativePath: latest.pdf_path as string, revision: latest.pdf_revision }
    }

    const finalAbsolute = path.join(folder, ...relativePath.split('/'))
    mkdirSync(path.dirname(finalAbsolute), { recursive: true })

    const previousAbsolute = invoice.pdf_path ? absoluteOf(invoice.pdf_path) : null
    if (previousAbsolute && existsSync(previousAbsolute)) {
      const historyDir = path.join(folder, '.app', 'history', 'invoices', String(invoice.id))
      mkdirSync(historyDir, { recursive: true })
      const historyName = `${invoice.pdf_revision ?? 0}_${Date.now()}.pdf`
      copyFileSync(previousAbsolute, path.join(historyDir, historyName))
    }

    // The prior good file must survive a failed promotion. Rename onto the final path first —
    // on the same path this atomically replaces it (POSIX rename semantics: no window where
    // the file is missing); only once that has actually succeeded do we clean up an old file
    // at a now-stale *different* path (an edit that moved the deterministic filename). If the
    // rename itself throws (cross-device, permission, a sync client holding a lock), the prior
    // file — same path or different — is still exactly as it was, and the DB is never updated.
    try {
      renameSync(pendingAbsolute, finalAbsolute)
    } catch (error) {
      removeQuiet(pendingAbsolute)
      clearPending(invoice.id)
      throw error
    }

    if (previousAbsolute && previousAbsolute !== finalAbsolute) {
      removeQuiet(previousAbsolute)
    }

    db.prepare(
      'UPDATE invoices SET pdf_path = ?, pdf_revision = ?, pdf_pending_path = NULL, pdf_pending_revision = NULL WHERE id = ?'
    ).run(relativePath, targetRevision, invoice.id)

    return { relativePath, revision: targetRevision }
  }

  async function ensureCurrentPdf(invoiceId: number): Promise<PdfResult> {
    const invoice = getInvoice(invoiceId)

    if (invoice.source === 'imported') {
      if (!invoice.pdf_path) {
        throw new Error('Imported invoice has no stored PDF file')
      }
      if (!existsSync(absoluteOf(invoice.pdf_path))) {
        throw new Error('Imported invoice PDF file was not found on disk')
      }
      // Imported bytes are never regenerated; content_revision still stands in for "the version
      // callers last saw," since imported invoices have no separate generation revision.
      return { relativePath: invoice.pdf_path, revision: invoice.content_revision }
    }

    const isCurrent =
      invoice.pdf_revision !== null &&
      invoice.pdf_revision >= invoice.content_revision &&
      invoice.pdf_path !== null &&
      existsSync(absoluteOf(invoice.pdf_path))

    if (isCurrent) {
      return { relativePath: invoice.pdf_path as string, revision: invoice.pdf_revision as number }
    }

    return regenerate(invoice)
  }

  return { ensureCurrentPdf }
}

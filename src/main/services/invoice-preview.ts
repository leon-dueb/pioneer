import type Database from 'better-sqlite3'
import type { Customer, Invoice, Settings } from '../../shared/types'
import type { InvoiceDraftInput, PdfResult } from '../../shared/contracts'
import { renderInvoicePdfBuffer, type InvoiceRenderInput } from '../lib/qr-invoice'

export type InvoicePreviewDeps = {
  db: Database.Database
  company: Settings['company'] | (() => Settings['company'])
}

/** Shown where the invoice number goes until saving allocates a real one. */
export const DRAFT_NUMBER_PLACEHOLDER = 'Entwurf'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
// The QR amount field holds at most 12 characters including the decimals.
const MAX_QR_TOTAL = 999_999_999.99

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function finiteOrZero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

const EMPTY_CUSTOMER: InvoiceRenderInput['customer'] = {
  name: '',
  street: null,
  street_number: null,
  zip: null,
  city: null,
  country: 'CH'
}

/**
 * Renders the invoice PDF for an unsaved draft, entirely in memory. Read-only: it only SELECTs,
 * allocates no invoice number and writes no file. The renderer sends partial drafts while the
 * user types, so missing pieces render as blanks (no customer, no lines, zero total); only things
 * the user must fix (an unknown customer, a negative total, incomplete company data) throw.
 */
export async function renderInvoiceDraftPreview(
  deps: InvoicePreviewDeps,
  draft: InvoiceDraftInput
): Promise<PdfResult> {
  if (typeof draft !== 'object' || draft === null) {
    throw new Error('Die Vorschau braucht einen Rechnungsentwurf.')
  }
  const { db } = deps
  const company = typeof deps.company === 'function' ? deps.company() : deps.company

  let number = DRAFT_NUMBER_PLACEHOLDER
  let revision = 0
  if (draft.id !== undefined && draft.id !== null) {
    const existing = Number.isInteger(draft.id)
      ? (db.prepare('SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL').get(draft.id) as
          | Invoice
          | undefined)
      : undefined
    if (!existing) {
      throw new Error('Die Rechnung wurde nicht gefunden. Lade sie neu.')
    }
    if (existing.source !== 'generated') {
      throw new Error('Importierte Rechnungen haben keine Vorschau. Öffne das importierte PDF.')
    }
    number = existing.number
    revision = existing.content_revision
  }

  let customer = EMPTY_CUSTOMER
  if (typeof draft.customer_id === 'number' && draft.customer_id > 0) {
    const found = Number.isInteger(draft.customer_id)
      ? (db
          .prepare('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL')
          .get(draft.customer_id) as Customer | undefined)
      : undefined
    if (!found) {
      throw new Error('Der Kunde wurde nicht gefunden. Wähle einen anderen Kunden.')
    }
    customer = found
  }

  const items = (Array.isArray(draft.items) ? draft.items : []).map((line) => ({
    description: typeof line?.description === 'string' ? line.description : '',
    quantity: finiteOrZero(line?.quantity),
    unit: stringOrNull(line?.unit),
    unit_price: finiteOrZero(line?.unit_price)
  }))
  // Same rounding as saveInvoice, so the preview shows the total that saving will store.
  const total = round2(
    items.reduce((sum, line) => sum + round2(line.quantity * line.unit_price), 0)
  )
  if (total < 0) {
    throw new Error('Das Total ist negativ. Prüfe Mengen und Preise der Positionen.')
  }
  if (total > MAX_QR_TOTAL) {
    throw new Error('Das Total ist zu gross für den QR-Zahlteil. Prüfe Mengen und Preise.')
  }

  const date = typeof draft.date === 'string' && ISO_DATE.test(draft.date) ? draft.date : '-'
  const dueDate =
    typeof draft.due_date === 'string' && ISO_DATE.test(draft.due_date) ? draft.due_date : null

  const pdf = await renderInvoicePdfBuffer({
    invoice: {
      number,
      date,
      due_date: dueDate,
      currency: 'CHF',
      description: stringOrNull(draft.description),
      notes: stringOrNull(draft.notes),
      total
    },
    customer,
    items,
    company
  })

  return {
    relativePath: '',
    revision,
    dataUrl: `data:application/pdf;base64,${pdf.toString('base64')}`
  }
}

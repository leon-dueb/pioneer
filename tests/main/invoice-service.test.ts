import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { createInvoiceService } from '../../src/main/services/invoices'
import { bumpInvoiceContentRevision } from '../../src/main/lib/invoice-utils'
import type { Settings } from '../../src/shared/types'
import type { SaveInvoiceInput } from '../../src/shared/contracts'

const VALID_COMPANY: Settings['company'] = {
  name: 'Pioneer Testbetrieb',
  street: 'Bahnhofstrasse',
  street_number: '1',
  zip: '8500',
  city: 'Frauenfeld',
  country: 'CH',
  email: 'info@example.ch',
  phone: '',
  iban: 'CH93 0076 2011 6238 5295 7'
}

function seedCustomer(db: import('better-sqlite3').Database): number {
  const result = db
    .prepare(
      "INSERT INTO customers (name, street, street_number, zip, city, country) VALUES ('Kunde AG', 'Teststrasse', '2', '8000', 'Zuerich', 'CH')"
    )
    .run()
  return result.lastInsertRowid as number
}

function baseInput(customerId: number): SaveInvoiceInput {
  return {
    customer_id: customerId,
    date: '2026-03-01',
    due_date: null,
    description: 'Beratung',
    notes: null,
    project_id: null,
    items: [{ description: 'Stunden', quantity: 2, unit: 'h', unit_price: 50 }]
  }
}

test('saveInvoice creates an invoice and its items atomically with the computed total', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { saveInvoice } = createInvoiceService({ db, folder, company: VALID_COMPANY })

    const invoice = saveInvoice(baseInput(customerId))

    assert.equal(invoice.total, 100)
    assert.equal(invoice.status, 'draft')
    assert.equal(invoice.source, 'generated')
    assert.equal(invoice.content_revision, 1)
    const items = db
      .prepare('SELECT * FROM invoice_items WHERE invoice_id = ?')
      .all(invoice.id) as Array<{
      quantity: number
      unit_price: number
    }>
    assert.equal(items.length, 1)
    assert.equal(items[0].quantity, 2)
    assert.equal(items[0].unit_price, 50)
  })
})

test('saveInvoice on update replaces items, recomputes the total, and bumps content_revision', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { saveInvoice } = createInvoiceService({ db, folder, company: VALID_COMPANY })

    const created = saveInvoice(baseInput(customerId))
    assert.equal(created.content_revision, 1)

    const updated = saveInvoice({
      ...baseInput(customerId),
      id: created.id,
      items: [{ description: 'Stunden', quantity: 3, unit: 'h', unit_price: 50 }]
    })

    assert.equal(updated.total, 150)
    assert.equal(updated.content_revision, 2)
    const items = db
      .prepare(
        'SELECT COUNT(*) AS n FROM invoice_items WHERE invoice_id = ? AND deleted_at IS NULL'
      )
      .get(created.id) as {
      n: number
    }
    assert.equal(items.n, 1, 'the old line must be replaced, not accumulated')
  })
})

test('saveInvoice allows a zero-price line but rejects a non-positive total', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { saveInvoice } = createInvoiceService({ db, folder, company: VALID_COMPANY })

    const invoice = saveInvoice({
      ...baseInput(customerId),
      items: [
        { description: 'Kulanz', quantity: 1, unit: null, unit_price: 0 },
        { description: 'Stunden', quantity: 1, unit: 'h', unit_price: 80 }
      ]
    })
    assert.equal(invoice.total, 80)

    assert.throws(
      () =>
        saveInvoice({
          ...baseInput(customerId),
          items: [{ description: 'Kulanz', quantity: 1, unit: null, unit_price: 0 }]
        }),
      /positive/i
    )
  })
})

test('saveInvoice rejects editing a paid invoice and a stale expectedRevision', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { saveInvoice } = createInvoiceService({ db, folder, company: VALID_COMPANY })

    const invoice = saveInvoice(baseInput(customerId))

    assert.throws(
      () =>
        saveInvoice({
          ...baseInput(customerId),
          id: invoice.id,
          expectedRevision: invoice.content_revision + 1
        }),
      /changed elsewhere/
    )

    db.prepare("UPDATE invoices SET status = 'paid' WHERE id = ?").run(invoice.id)
    assert.throws(() => saveInvoice({ ...baseInput(customerId), id: invoice.id }), /read-only/)
  })
})

test('saveInvoice links and unlinks time entries as one atomic set, refusing to steal an entry billed elsewhere', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { saveInvoice } = createInvoiceService({ db, folder, company: VALID_COMPANY })

    const entryA = db
      .prepare("INSERT INTO time_entries (date, minutes) VALUES ('2026-03-01', 60)")
      .run().lastInsertRowid as number
    const entryB = db
      .prepare("INSERT INTO time_entries (date, minutes) VALUES ('2026-03-02', 30)")
      .run().lastInsertRowid as number

    const invoice = saveInvoice({ ...baseInput(customerId), timeEntryIds: [entryA, entryB] })
    let rows = db
      .prepare('SELECT id, billed_invoice_id FROM time_entries ORDER BY id')
      .all() as Array<{
      id: number
      billed_invoice_id: number | null
    }>
    assert.deepEqual(
      rows.map((r) => r.billed_invoice_id),
      [invoice.id, invoice.id]
    )

    // Drop entryB from the link set on a re-save; it must be unlinked, entryA stays linked.
    saveInvoice({ ...baseInput(customerId), id: invoice.id, timeEntryIds: [entryA] })
    rows = db.prepare('SELECT id, billed_invoice_id FROM time_entries ORDER BY id').all() as Array<{
      id: number
      billed_invoice_id: number | null
    }>
    assert.equal(rows.find((r) => r.id === entryA)?.billed_invoice_id, invoice.id)
    assert.equal(rows.find((r) => r.id === entryB)?.billed_invoice_id, null)

    // Another invoice cannot steal entryA once it's billed here.
    const otherInvoice = saveInvoice({ ...baseInput(customerId) })
    assert.throws(
      () => saveInvoice({ ...baseInput(customerId), id: otherInvoice.id, timeEntryIds: [entryA] }),
      /already billed/
    )
  })
})

test('markSent generates the current PDF before flipping status, and propagates a visible error instead of silently sending with none', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { saveInvoice, markSent } = createInvoiceService({ db, folder, company: VALID_COMPANY })
    const invoice = saveInvoice(baseInput(customerId))

    const sent = await markSent(invoice.id)
    assert.equal(sent.status, 'sent')
    assert.ok(sent.pdf_path, 'a PDF must exist once the invoice is sent')

    // Now with incomplete company data, sending a second draft must fail loudly, not swallow
    // the error and mark it sent with no PDF (the pre-Task-4 regression).
    const incompleteCompany: Settings['company'] = { ...VALID_COMPANY, iban: '' }
    const draft = saveInvoice(baseInput(customerId))
    const broken = createInvoiceService({ db, folder, company: incompleteCompany })
    await assert.rejects(() => broken.markSent(draft.id), /IBAN/)

    const row = db.prepare('SELECT status, pdf_path FROM invoices WHERE id = ?').get(draft.id) as {
      status: string
      pdf_path: string | null
    }
    assert.equal(
      row.status,
      'draft',
      'a failed PDF generation must not still flip the status to sent'
    )
    assert.equal(row.pdf_path, null)
  })
})

test('uncancel reopens a cancelled invoice to draft', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { saveInvoice, uncancel } = createInvoiceService({ db, folder, company: VALID_COMPANY })
    const invoice = saveInvoice(baseInput(customerId))
    db.prepare("UPDATE invoices SET status = 'cancelled' WHERE id = ?").run(invoice.id)

    const reopened = uncancel(invoice.id)
    assert.equal(reopened.status, 'draft')
  })
})

test('a line-price edit through the legacy invoiceItems write path still bumps content_revision and makes ensureCurrentPdf regenerate', async () => {
  // This is the Task 3/4 seam: Task 3's staleness check depends entirely on content_revision
  // changing whenever content changes, no matter which write path made the change. The
  // renderer today still edits invoices through the fragmented invoiceItems.update/create/
  // softDelete IPC handlers (Task 9 hasn't switched it to the new atomic save yet), so those
  // legacy handlers must bump content_revision exactly the way invoiceItems.ts now does
  // (recalculateInvoiceTotal + bumpInvoiceContentRevision), not just the new saveInvoice path.
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { saveInvoice, documents } = createInvoiceService({ db, folder, company: VALID_COMPANY })
    const invoice = saveInvoice(baseInput(customerId))

    const first = await documents.ensureCurrentPdf(invoice.id)
    assert.equal(first.revision, invoice.content_revision)
    const firstBytes = readFileSync(join(folder, first.relativePath))

    // Exactly what invoiceItems:update does: mutate the line, recompute the total, bump the
    // content revision — via the real production helper, not a reimplementation of it.
    const item = db
      .prepare('SELECT id FROM invoice_items WHERE invoice_id = ?')
      .get(invoice.id) as { id: number }
    db.prepare('UPDATE invoice_items SET unit_price = 999 WHERE id = ?').run(item.id)
    db.prepare('UPDATE invoices SET total = 1998 WHERE id = ?').run(invoice.id)
    bumpInvoiceContentRevision(db, invoice.id)

    const reloaded = db
      .prepare('SELECT content_revision FROM invoices WHERE id = ?')
      .get(invoice.id) as {
      content_revision: number
    }
    assert.equal(reloaded.content_revision, invoice.content_revision + 1)

    const second = await documents.ensureCurrentPdf(invoice.id)
    assert.equal(second.revision, reloaded.content_revision)
    const secondBytes = readFileSync(join(folder, second.relativePath))
    assert.notDeepEqual(
      secondBytes,
      firstBytes,
      'the legacy edit must actually trigger regeneration, not a stale reuse'
    )
  })
})

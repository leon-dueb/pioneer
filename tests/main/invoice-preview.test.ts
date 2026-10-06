import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { renderInvoiceDraftPreview } from '../../src/main/services/invoice-preview'
import { nextInvoiceNumber } from '../../src/main/lib/invoice-utils'
import type { Settings } from '../../src/shared/types'
import type { InvoiceDraftInput, PdfResult } from '../../src/shared/contracts'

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
  return db
    .prepare(
      "INSERT INTO customers (name, street, street_number, zip, city, country) VALUES ('Muster Kunde', 'Teststrasse', '2', '8000', 'Zuerich', 'CH')"
    )
    .run().lastInsertRowid as number
}

function pdfBytes(result: PdfResult): Buffer {
  assert.ok(result.dataUrl?.startsWith('data:application/pdf;base64,'))
  return Buffer.from(result.dataUrl.slice('data:application/pdf;base64,'.length), 'base64')
}

/** The text PDFKit drew, from its compressed content streams (hex-encoded TJ strings). */
function pdfText(bytes: Buffer): string {
  const raw = bytes.toString('latin1')
  let text = ''
  for (const match of raw.matchAll(/stream\n([\s\S]*?)\nendstream/g)) {
    let content: string
    try {
      content = inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1')
    } catch {
      continue
    }
    for (const tj of content.matchAll(/\[(.*?)\] TJ/g)) {
      for (const hex of tj[1].matchAll(/<([0-9a-f]+)>/g)) {
        text += Buffer.from(hex[1], 'hex').toString('latin1')
      }
      text += '\n'
    }
  }
  return text
}

const DRAFT: InvoiceDraftInput = {
  date: '2026-03-10',
  due_date: '2026-04-09',
  description: 'Webseite Relaunch',
  notes: null,
  project_id: null,
  items: [
    { description: 'Konzept', quantity: 2, unit: 'h', unit_price: 120 },
    { description: 'Umsetzung', quantity: 1.5, unit: 'h', unit_price: 99.9 }
  ]
}

test('invoice preview: a draft renders a PDF with the placeholder number and writes nothing', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const filesBefore = readdirSync(folder, { recursive: true }).sort()
    const changesBefore = (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n

    const result = await renderInvoiceDraftPreview(
      { db, company: VALID_COMPANY },
      { ...DRAFT, customer_id: customerId }
    )

    const bytes = pdfBytes(result)
    assert.ok(bytes.length > 1000)
    assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-')
    assert.equal(result.relativePath, '')
    assert.equal(result.revision, 0)
    const text = pdfText(bytes)
    assert.match(text, /Nr\.: Entwurf/)
    assert.match(text, /Muster Kunde/)
    assert.match(text, /389\.85/)

    const changesAfter = (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n
    assert.equal(changesAfter, changesBefore)
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM invoices').get() as { n: number }).n, 0)
    assert.equal(nextInvoiceNumber(db, 2026), 'INV-2026-001')
    assert.deepEqual(readdirSync(folder, { recursive: true }).sort(), filesBefore)
  })
})

test('invoice preview: editing an existing invoice shows its number and leaves it untouched', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const id = db
      .prepare(
        `INSERT INTO invoices (number, customer_id, date, status, total, currency, source, content_revision)
         VALUES ('INV-2026-007', ?, '2026-03-01', 'draft', 100, 'CHF', 'generated', 3)`
      )
      .run(customerId).lastInsertRowid as number
    const before = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id)

    const result = await renderInvoiceDraftPreview(
      { db, company: VALID_COMPANY },
      { ...DRAFT, id, expectedRevision: 3, customer_id: customerId }
    )

    assert.equal(result.revision, 3)
    assert.match(pdfText(pdfBytes(result)), /Nr\.: INV-2026-007/)
    assert.deepEqual(db.prepare('SELECT * FROM invoices WHERE id = ?').get(id), before)
  })
})

test('invoice preview: partial drafts render instead of throwing', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    const deps = { db, company: VALID_COMPANY }
    const partials: InvoiceDraftInput[] = [
      {},
      { customer_id: null, date: '', items: [] },
      { customer_id: 0, date: '2026-0', due_date: 'morgen', items: null },
      {
        date: '2026-03-10',
        items: [
          {},
          { description: 'Halb getippt', quantity: Number.NaN, unit_price: 50 },
          { description: 'Gratis', quantity: 1, unit_price: 0 }
        ]
      }
    ]
    for (const draft of partials) {
      const bytes = pdfBytes(await renderInvoiceDraftPreview(deps, draft))
      assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-')
    }
  })
})

test('invoice preview: drafts the user must fix give a clear error', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    const deps = { db, company: VALID_COMPANY }

    await assert.rejects(
      renderInvoiceDraftPreview(deps, { ...DRAFT, customer_id: 999 }),
      /Der Kunde wurde nicht gefunden/
    )
    await assert.rejects(
      renderInvoiceDraftPreview(deps, { ...DRAFT, id: 999 }),
      /Die Rechnung wurde nicht gefunden/
    )
    await assert.rejects(
      renderInvoiceDraftPreview(deps, {
        items: [{ description: 'Rabatt', quantity: 1, unit_price: -10 }]
      }),
      /Das Total ist negativ/
    )
    await assert.rejects(
      renderInvoiceDraftPreview(deps, {
        items: [{ description: 'Zu viel', quantity: 1e6, unit_price: 1e6 }]
      }),
      /Das Total ist zu gross/
    )
    await assert.rejects(
      renderInvoiceDraftPreview(deps, null as unknown as InvoiceDraftInput),
      /braucht einen Rechnungsentwurf/
    )
    await assert.rejects(
      renderInvoiceDraftPreview({ db, company: { ...VALID_COMPANY, iban: '' } }, DRAFT),
      /QR-Zahlteil kann nicht erstellt werden.*IBAN/
    )
  })
})

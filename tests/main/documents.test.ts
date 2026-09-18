import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from './cases'
import { withBooks, seedImportedPdf } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { createDocumentService } from '../../src/main/services/documents'
import { reconcilePendingInvoicePdfs } from '../../src/main/lib/startup-maintenance'
import type { Settings } from '../../src/shared/types'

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

const INCOMPLETE_COMPANY: Settings['company'] = {
  ...VALID_COMPANY,
  iban: ''
}

function seedGeneratedInvoice(db: import('better-sqlite3').Database, total: number): number {
  db.prepare(
    "INSERT INTO customers (id, name, street, street_number, zip, city, country) VALUES (101, 'Muster Kunde', 'Teststrasse', '2', '8000', 'Zuerich', 'CH')"
  ).run()
  const result = db
    .prepare(
      `INSERT INTO invoices (number, customer_id, date, status, total, currency, source, content_revision)
       VALUES ('INV-1', 101, '2026-01-15', 'sent', ?, 'CHF', 'generated', 1)`
    )
    .run(total)
  const invoiceId = result.lastInsertRowid as number
  db.prepare(
    "INSERT INTO invoice_items (invoice_id, description, quantity, unit_price) VALUES (?, 'Beratung', 1, ?)"
  ).run(invoiceId, total)
  return invoiceId
}

test('documents ensureCurrentPdf serves imported PDF bytes unchanged and never regenerates them', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const original = Buffer.from('%PDF-1.4\nsynthetic fixture\n')
    const id = seedImportedPdf(db, folder, original)

    const { ensureCurrentPdf } = createDocumentService({ db, folder, company: VALID_COMPANY })
    const result = await ensureCurrentPdf(id)

    assert.deepEqual(readFileSync(join(folder, result.relativePath)), original)
    assert.equal(result.revision, 1)

    // Calling again must not touch the file or attempt generation for an imported invoice.
    const again = await ensureCurrentPdf(id)
    assert.deepEqual(readFileSync(join(folder, again.relativePath)), original)
  })
})

test('documents ensureCurrentPdf regenerates on a content_revision bump and preserves the prior bytes in history', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const id = seedGeneratedInvoice(db, 100)

    const { ensureCurrentPdf } = createDocumentService({ db, folder, company: VALID_COMPANY })
    const first = await ensureCurrentPdf(id)
    assert.equal(first.revision, 1)
    const firstBytes = readFileSync(join(folder, first.relativePath))

    // A CHF 100 -> CHF 150 price edit: Task 4 will do this via the real save path; here we do
    // exactly what that path is contracted to do — bump content_revision on a content change.
    db.prepare('UPDATE invoices SET total = 150, content_revision = 2 WHERE id = ?').run(id)

    const second = await ensureCurrentPdf(id)
    assert.equal(second.revision, 2)
    const secondBytes = readFileSync(join(folder, second.relativePath))
    assert.notDeepEqual(secondBytes, firstBytes, 'regenerated PDF must reflect the new total')

    const historyDir = join(folder, '.app', 'history', 'invoices', String(id))
    const historyFiles = readdirSync(historyDir)
    assert.equal(historyFiles.length, 1)
    assert.deepEqual(readFileSync(join(historyDir, historyFiles[0])), firstBytes)

    // Only one apparently-current file for this invoice.
    const invoiceDir = join(folder, '2026', 'INV')
    assert.deepEqual(readdirSync(invoiceDir), ['INV-1_Muster_Kunde.pdf'])

    const row = db
      .prepare(
        'SELECT pdf_revision, pdf_pending_path, pdf_pending_revision FROM invoices WHERE id = ?'
      )
      .get(id) as {
      pdf_revision: number
      pdf_pending_path: string | null
      pdf_pending_revision: number | null
    }
    assert.equal(row.pdf_revision, 2)
    assert.equal(row.pdf_pending_path, null)
    assert.equal(row.pdf_pending_revision, null)
  })
})

test('documents ensureCurrentPdf preserves the prior good PDF when the final promotion step fails', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const id = seedGeneratedInvoice(db, 100)

    const { ensureCurrentPdf } = createDocumentService({ db, folder, company: VALID_COMPANY })
    const first = await ensureCurrentPdf(id)
    const firstBytes = readFileSync(join(folder, first.relativePath))

    // Renaming the customer moves the deterministic visible path (number/date/customer encode
    // the filename); bump content_revision the same way a real content edit would.
    db.prepare("UPDATE customers SET name = 'Neuer Kunde' WHERE id = 101").run()
    db.prepare('UPDATE invoices SET content_revision = 2 WHERE id = ?').run(id)

    // Force the final rename to fail: pre-occupy the new deterministic path with a directory,
    // so renaming a file onto it throws (EISDIR), simulating a real promotion failure
    // (cross-device link, permission, a sync client holding a lock).
    const blockedPath = join(folder, '2026', 'INV', 'INV-1_Neuer_Kunde.pdf')
    mkdirSync(blockedPath, { recursive: true })

    await assert.rejects(() => ensureCurrentPdf(id))

    // The prior good file, at its original path, must be untouched.
    assert.equal(existsSync(join(folder, first.relativePath)), true)
    assert.deepEqual(readFileSync(join(folder, first.relativePath)), firstBytes)

    const row = db
      .prepare(
        'SELECT pdf_path, pdf_revision, pdf_pending_path, pdf_pending_revision FROM invoices WHERE id = ?'
      )
      .get(id) as {
      pdf_path: string
      pdf_revision: number
      pdf_pending_path: string | null
      pdf_pending_revision: number | null
    }
    // The DB must still point at the prior good revision, not a promotion that never happened.
    assert.equal(row.pdf_path, first.relativePath)
    assert.equal(row.pdf_revision, first.revision)
    assert.equal(
      row.pdf_pending_path,
      null,
      'a failed promotion must not leave a dangling pending pointer'
    )
    assert.equal(row.pdf_pending_revision, null)

    const pendingDir = join(folder, '.app', 'pending', 'invoices')
    if (existsSync(pendingDir)) {
      assert.deepEqual(readdirSync(pendingDir), [])
    }
  })
})

test('documents ensureCurrentPdf lets a faster newer generation win and discards a stale completion', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const id = seedGeneratedInvoice(db, 100)

    const baseline = createDocumentService({ db, folder, company: VALID_COMPANY })
    await baseline.ensureCurrentPdf(id)

    db.prepare('UPDATE invoices SET total = 150, content_revision = 2 WHERE id = ?').run(id)

    const finalAbsolute = join(folder, '2026', 'INV', 'INV-1_Muster_Kunde.pdf')
    const newerMarker = Buffer.from('REV3-MARKER-ALREADY-CURRENT')

    const racing = createDocumentService({
      db,
      folder,
      company: VALID_COMPANY,
      __testOnlyAfterGenerate: () => {
        // Simulate a second, faster caller having already generated and promoted revision 3
        // for the same invoice while our (stale) revision-2 generation was still writing.
        mkdirSync(join(folder, '2026', 'INV'), { recursive: true })
        writeFileSync(finalAbsolute, newerMarker)
        db.prepare(
          'UPDATE invoices SET content_revision = 3, pdf_revision = 3, pdf_path = ?, pdf_pending_path = NULL, pdf_pending_revision = NULL WHERE id = ?'
        ).run('2026/INV/INV-1_Muster_Kunde.pdf', id)
      }
    })

    const result = await racing.ensureCurrentPdf(id)

    assert.equal(
      result.revision,
      3,
      'must report the newer revision, not the stale one it was generating'
    )
    assert.deepEqual(
      readFileSync(finalAbsolute),
      newerMarker,
      'the newer file must not be clobbered by the stale completion'
    )

    const row = db.prepare('SELECT pdf_revision FROM invoices WHERE id = ?').get(id) as {
      pdf_revision: number
    }
    assert.equal(row.pdf_revision, 3)

    const pendingDir = join(folder, '.app', 'pending', 'invoices')
    if (existsSync(pendingDir)) {
      assert.deepEqual(
        readdirSync(pendingDir),
        [],
        'the discarded stale attempt must not leave an orphan pending file'
      )
    }
  })
})

test('reconcilePendingInvoicePdfs discards a crash-interrupted generation without touching the last promoted PDF', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const id = seedGeneratedInvoice(db, 100)

    const { ensureCurrentPdf } = createDocumentService({ db, folder, company: VALID_COMPANY })
    const promoted = await ensureCurrentPdf(id)

    // Simulate a crash: a second edit started generating revision 2, wrote a (possibly
    // incomplete) staged file and recorded intent, then the process died before promoting.
    const pendingRelative = '.app/pending/invoices/orphan.pdf'
    const pendingAbsolute = join(folder, ...pendingRelative.split('/'))
    mkdirSync(join(folder, '.app', 'pending', 'invoices'), { recursive: true })
    writeFileSync(pendingAbsolute, Buffer.from('incomplete'))
    db.prepare(
      'UPDATE invoices SET content_revision = 2, pdf_pending_path = ?, pdf_pending_revision = 2 WHERE id = ?'
    ).run(pendingRelative, id)

    reconcilePendingInvoicePdfs(db, folder)

    assert.equal(existsSync(pendingAbsolute), false, 'the orphaned staged file must be removed')
    const row = db
      .prepare(
        'SELECT pdf_path, pdf_revision, pdf_pending_path, pdf_pending_revision FROM invoices WHERE id = ?'
      )
      .get(id) as {
      pdf_path: string
      pdf_revision: number
      pdf_pending_path: string | null
      pdf_pending_revision: number | null
    }
    assert.equal(row.pdf_pending_path, null)
    assert.equal(row.pdf_pending_revision, null)
    // The last successfully promoted PDF (revision 1) still stands as current — reconciliation
    // never resurrects or invents a result for the interrupted revision-2 attempt.
    assert.equal(row.pdf_path, promoted.relativePath)
    assert.equal(row.pdf_revision, promoted.revision)
    assert.deepEqual(
      readFileSync(join(folder, row.pdf_path)),
      readFileSync(join(folder, promoted.relativePath))
    )
  })
})

test('documents ensureCurrentPdf gives a correctable error for incomplete QR company data, leaving prior state untouched', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const id = seedGeneratedInvoice(db, 100)

    const { ensureCurrentPdf } = createDocumentService({ db, folder, company: INCOMPLETE_COMPANY })

    await assert.rejects(() => ensureCurrentPdf(id), /IBAN/)

    const row = db
      .prepare(
        'SELECT pdf_path, pdf_revision, pdf_pending_path, pdf_pending_revision FROM invoices WHERE id = ?'
      )
      .get(id) as {
      pdf_path: string | null
      pdf_revision: number | null
      pdf_pending_path: string | null
      pdf_pending_revision: number | null
    }
    assert.equal(row.pdf_path, null)
    assert.equal(row.pdf_revision, null)
    assert.equal(
      row.pdf_pending_path,
      null,
      'a failed generation must not leave a dangling pending pointer'
    )
    assert.equal(row.pdf_pending_revision, null)

    // Correctable: fixing the company data and retrying must succeed.
    const { ensureCurrentPdf: retry } = createDocumentService({
      db,
      folder,
      company: VALID_COMPANY
    })
    const result = await retry(id)
    assert.equal(result.revision, 1)
  })
})

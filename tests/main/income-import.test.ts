import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { createIncomeImportService } from '../../src/main/services/income-import'
import type { Settings } from '../../src/shared/types'
import type { ImportIncomeInput, UpdateImportedInvoiceInput } from '../../src/shared/contracts'

const VALID_ACCOUNTS: Settings['accounts'] = [
  { name: 'Geschäftskonto', type: 'business', is_default: true },
  { name: 'Privatkonto', type: 'private', is_default: true }
]

function seedCustomer(db: import('better-sqlite3').Database): number {
  return db.prepare("INSERT INTO customers (name) VALUES ('Fremdfirma AG')").run()
    .lastInsertRowid as number
}

function syntheticPdf(marker: string): Buffer {
  return Buffer.from(`%PDF-1.4\n% synthetic fixture ${marker}\n%%EOF\n`)
}

function baseImport(
  customerId: number,
  overrides: Partial<ImportIncomeInput> = {}
): ImportIncomeInput {
  return {
    customer_id: customerId,
    date: '2026-02-01',
    due_date: '2026-03-01',
    amount: 320,
    description: 'Fremdrechnung Materiallieferung',
    external_number: 'RE-9981',
    pdf: { name: 'invoice.pdf', base64: syntheticPdf('original').toString('base64') },
    payment: null,
    confirmedChf: true,
    ...overrides
  }
}

test('importPdf creates an open imported invoice with byte-identical stored PDF and an IMP number', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { importPdf } = createIncomeImportService({ db, folder, accounts: VALID_ACCOUNTS })

    const result = importPdf(baseImport(customerId))

    assert.equal(result.kind, 'created')
    if (result.kind !== 'created') return
    assert.match(result.invoice.number, /^IMP-2026-\d{3}$/)
    assert.equal(result.invoice.source, 'imported')
    assert.equal(result.invoice.status, 'sent')
    assert.equal(result.invoice.total, 320)
    assert.equal(result.invoice.external_number, 'RE-9981')
    assert.ok(result.invoice.pdf_path)
    assert.deepEqual(
      readFileSync(join(folder, result.invoice.pdf_path as string)),
      syntheticPdf('original')
    )

    const pendingDir = join(folder, '.app', 'pending', 'invoices')
    if (existsSync(pendingDir)) {
      assert.deepEqual(
        readdirSync(pendingDir),
        [],
        'the staged copy must not be left behind after a successful import'
      )
    }
  })
})

test('importPdf with a payment creates the invoice already paid, atomic with its transaction', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { importPdf } = createIncomeImportService({ db, folder, accounts: VALID_ACCOUNTS })

    const result = importPdf(
      baseImport(customerId, {
        payment: { date: '2026-02-05', account: 'business', notes: 'per Banküberweisung' }
      })
    )

    assert.equal(result.kind, 'created')
    if (result.kind !== 'created') return
    assert.equal(result.invoice.status, 'paid')

    const transactions = db
      .prepare(
        'SELECT amount, account_name, invoice_id FROM transactions WHERE invoice_id = ? AND deleted_at IS NULL'
      )
      .all(result.invoice.id) as Array<{ amount: number; account_name: string; invoice_id: number }>
    assert.equal(transactions.length, 1)
    assert.equal(transactions[0].amount, 320)
    assert.equal(transactions[0].account_name, 'Geschäftskonto')
  })
})

test('importPdf detects an active duplicate by content hash and creates no second row', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { importPdf } = createIncomeImportService({ db, folder, accounts: VALID_ACCOUNTS })

    const first = importPdf(baseImport(customerId))
    assert.equal(first.kind, 'created')
    if (first.kind !== 'created') return

    const second = importPdf(baseImport(customerId, { external_number: 'RE-9982' }))
    assert.deepEqual(second, { kind: 'duplicate', invoiceId: first.invoice.id, deleted: false })

    const count = db.prepare('SELECT COUNT(*) AS n FROM invoices').get() as { n: number }
    assert.equal(count.n, 1)
  })
})

test('importPdf detects a soft-deleted duplicate and reports it as deleted', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { importPdf } = createIncomeImportService({ db, folder, accounts: VALID_ACCOUNTS })

    const first = importPdf(baseImport(customerId))
    assert.equal(first.kind, 'created')
    if (first.kind !== 'created') return
    db.prepare('UPDATE invoices SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(
      first.invoice.id
    )

    const second = importPdf(baseImport(customerId, { external_number: 'RE-9982' }))
    assert.deepEqual(second, { kind: 'duplicate', invoiceId: first.invoice.id, deleted: true })
  })
})

test('importPdf rejects a file without a real PDF signature and a file over the size limit, touching neither DB nor disk', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { importPdf } = createIncomeImportService({ db, folder, accounts: VALID_ACCOUNTS })

    assert.throws(
      () =>
        importPdf(
          baseImport(customerId, {
            pdf: { name: 'fake.pdf', base64: Buffer.from('not a pdf').toString('base64') }
          })
        ),
      /PDF/
    )

    const oversized = Buffer.concat([syntheticPdf('big'), Buffer.alloc(26 * 1024 * 1024)])
    assert.throws(
      () =>
        importPdf(
          baseImport(customerId, { pdf: { name: 'big.pdf', base64: oversized.toString('base64') } })
        ),
      /gross|large|limit/i
    )

    const count = db.prepare('SELECT COUNT(*) AS n FROM invoices').get() as { n: number }
    assert.equal(count.n, 0)
    const pendingDir = join(folder, '.app', 'pending', 'invoices')
    if (existsSync(pendingDir)) {
      assert.deepEqual(readdirSync(pendingDir), [])
    }
  })
})

test('replaceImportedPdf archives the original bytes into history and stores the new bytes verbatim', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { importPdf, replaceImportedPdf } = createIncomeImportService({
      db,
      folder,
      accounts: VALID_ACCOUNTS
    })

    const created = importPdf(baseImport(customerId))
    assert.equal(created.kind, 'created')
    if (created.kind !== 'created') return

    const replaced = replaceImportedPdf(
      created.invoice.id,
      baseImport(customerId, {
        amount: 350,
        pdf: { name: 'corrected.pdf', base64: syntheticPdf('corrected').toString('base64') }
      })
    )

    assert.equal(replaced.total, 350)
    assert.equal(replaced.content_revision, created.invoice.content_revision + 1)
    assert.deepEqual(
      readFileSync(join(folder, replaced.pdf_path as string)),
      syntheticPdf('corrected')
    )

    const historyDir = join(folder, '.app', 'history', 'invoices', String(created.invoice.id))
    const historyFiles = readdirSync(historyDir)
    assert.equal(historyFiles.length, 1)
    assert.deepEqual(readFileSync(join(historyDir, historyFiles[0])), syntheticPdf('original'))
  })
})

test('replaceImportedPdf refuses a paid invoice', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { importPdf, replaceImportedPdf } = createIncomeImportService({
      db,
      folder,
      accounts: VALID_ACCOUNTS
    })

    const created = importPdf(baseImport(customerId))
    assert.equal(created.kind, 'created')
    if (created.kind !== 'created') return
    db.prepare("UPDATE invoices SET status = 'paid' WHERE id = ?").run(created.invoice.id)

    assert.throws(
      () =>
        replaceImportedPdf(
          created.invoice.id,
          baseImport(customerId, {
            pdf: { name: 'x.pdf', base64: syntheticPdf('x').toString('base64') }
          })
        ),
      /schreibgeschützt/
    )
  })
})

test('replaceImportedPdf refuses cancelled and closed-year invoices and keeps the previous file', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const otherId = db.prepare("INSERT INTO customers (name) VALUES ('Neukunde GmbH')").run()
      .lastInsertRowid as number
    const { importPdf, replaceImportedPdf } = createIncomeImportService({
      db,
      folder,
      accounts: VALID_ACCOUNTS
    })
    const created = importPdf(baseImport(customerId))
    assert.equal(created.kind, 'created')
    if (created.kind !== 'created') return
    const { id, pdf_path: pdfPath } = created.invoice
    const replacement = (overrides: Partial<ImportIncomeInput> = {}): ImportIncomeInput =>
      baseImport(otherId, {
        amount: 999,
        pdf: { name: 'new.pdf', base64: syntheticPdf('new').toString('base64') },
        ...overrides
      })
    const unchanged = (): void => {
      const row = db.prepare('SELECT total, pdf_path FROM invoices WHERE id = ?').get(id) as {
        total: number
        pdf_path: string
      }
      assert.equal(row.total, 320)
      assert.equal(row.pdf_path, pdfPath)
      assert.deepEqual(readFileSync(join(folder, pdfPath as string)), syntheticPdf('original'))
    }

    db.prepare("UPDATE invoices SET status = 'cancelled' WHERE id = ?").run(id)
    assert.throws(() => replaceImportedPdf(id, replacement()), /Storno/)
    unchanged()
    db.prepare("UPDATE invoices SET status = 'sent' WHERE id = ?").run(id)

    // Moving an open-year invoice into a closed year is refused too.
    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2025, 1, '{}')"
    ).run()
    assert.throws(
      () => replaceImportedPdf(id, replacement({ date: '2025-12-20' })),
      /abgeschlossen/
    )
    unchanged()

    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2026, 1, '{}')"
    ).run()
    assert.throws(() => replaceImportedPdf(id, replacement()), /abgeschlossen/)
    unchanged()
  })
})

function metadata(
  customerId: number,
  overrides: Partial<UpdateImportedInvoiceInput> = {}
): UpdateImportedInvoiceInput {
  const input = baseImport(customerId)
  return {
    customer_id: input.customer_id,
    date: input.date,
    due_date: input.due_date,
    amount: input.amount,
    description: input.description,
    external_number: input.external_number,
    confirmedChf: input.confirmedChf,
    ...overrides
  }
}

test('updateImported corrects the metadata, keeps the PDF bytes and files them under the new customer', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const otherId = db.prepare("INSERT INTO customers (name) VALUES ('Neukunde GmbH')").run()
      .lastInsertRowid as number
    const { importPdf, updateImported } = createIncomeImportService({
      db,
      folder,
      accounts: VALID_ACCOUNTS
    })

    const created = importPdf(baseImport(customerId))
    assert.equal(created.kind, 'created')
    if (created.kind !== 'created') return
    const before = created.invoice

    const updated = updateImported(
      before.id,
      metadata(otherId, {
        date: '2026-02-03',
        due_date: null,
        amount: 345.5,
        description: 'Materiallieferung korrigiert',
        external_number: 'RE-9982'
      })
    )

    assert.equal(updated.number, before.number)
    assert.equal(updated.customer_id, otherId)
    assert.equal(updated.date, '2026-02-03')
    assert.equal(updated.due_date, null)
    assert.equal(updated.total, 345.5)
    assert.equal(updated.description, 'Materiallieferung korrigiert')
    assert.equal(updated.external_number, 'RE-9982')
    assert.equal(updated.status, 'sent')
    assert.equal(updated.file_sha256, before.file_sha256)
    assert.equal(updated.content_revision, before.content_revision + 1)
    assert.notEqual(updated.pdf_path, before.pdf_path)
    assert.match(updated.pdf_path as string, /Neukunde/)
    assert.deepEqual(
      readFileSync(join(folder, updated.pdf_path as string)),
      syntheticPdf('original')
    )
    assert.equal(existsSync(join(folder, before.pdf_path as string)), false)
  })
})

test('updateImported refuses generated, paid, cancelled and closed-year invoices and unconfirmed CHF', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { importPdf, updateImported } = createIncomeImportService({
      db,
      folder,
      accounts: VALID_ACCOUNTS
    })
    const created = importPdf(baseImport(customerId))
    assert.equal(created.kind, 'created')
    if (created.kind !== 'created') return
    const id = created.invoice.id

    assert.throws(() => updateImported(id, metadata(customerId, { confirmedChf: false })), /CHF/)
    assert.throws(() => updateImported(id, metadata(customerId, { amount: 0 })), /positive/)

    const generatedId = db
      .prepare(
        "INSERT INTO invoices (number, customer_id, date, status, total, source) VALUES ('INV-2026-001', ?, '2026-01-10', 'draft', 100, 'generated')"
      )
      .run(customerId).lastInsertRowid as number
    assert.throws(() => updateImported(generatedId, metadata(customerId)), /importierte/)

    db.prepare("UPDATE invoices SET status = 'cancelled' WHERE id = ?").run(id)
    assert.throws(() => updateImported(id, metadata(customerId)), /Storno/)
    db.prepare("UPDATE invoices SET status = 'paid' WHERE id = ?").run(id)
    assert.throws(() => updateImported(id, metadata(customerId)), /schreibgeschützt/)

    db.prepare("UPDATE invoices SET status = 'sent' WHERE id = ?").run(id)
    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2026, 1, '{}')"
    ).run()
    assert.throws(() => updateImported(id, metadata(customerId)), /abgeschlossen/)
    assert.equal(
      (db.prepare('SELECT total FROM invoices WHERE id = ?').get(id) as { total: number }).total,
      320
    )
  })
})

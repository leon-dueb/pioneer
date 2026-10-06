import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { createTrashService } from '../../src/main/services/trash'

function seedCustomer(db: Database.Database, name = 'Kunde AG'): number {
  const result = db
    .prepare(
      "INSERT INTO customers (name, street, street_number, zip, city, country) VALUES (?, 'Teststrasse', '2', '8000', 'Zuerich', 'CH')"
    )
    .run(name)
  return result.lastInsertRowid as number
}

let invoiceNumberSeq = 0

function seedInvoiceWithItem(
  db: Database.Database,
  customerId: number,
  overrides: { status?: string; date?: string } = {}
): { invoiceId: number; itemId: number } {
  const status = overrides.status ?? 'sent'
  const date = overrides.date ?? '2026-03-01'
  invoiceNumberSeq += 1
  const number = `INV-2026-${String(invoiceNumberSeq).padStart(3, '0')}`
  const invoiceResult = db
    .prepare(
      "INSERT INTO invoices (number, customer_id, date, status, total, currency, source, content_revision) VALUES (?, ?, ?, ?, 100, 'CHF', 'generated', 1)"
    )
    .run(number, customerId, date, status)
  const invoiceId = invoiceResult.lastInsertRowid as number
  const itemResult = db
    .prepare(
      "INSERT INTO invoice_items (invoice_id, description, quantity, unit_price) VALUES (?, 'Beratung', 2, 50)"
    )
    .run(invoiceId)
  return { invoiceId, itemId: itemResult.lastInsertRowid as number }
}

function seedTimeEntry(db: Database.Database, invoiceId: number | null = null): number {
  const result = db
    .prepare(
      "INSERT INTO time_entries (date, project_id, minutes, note, billed_invoice_id) VALUES ('2026-02-15', NULL, 60, 'Arbeit', ?)"
    )
    .run(invoiceId)
  return result.lastInsertRowid as number
}

function seedExpense(db: Database.Database, date = '2026-04-01'): number {
  const result = db
    .prepare(
      "INSERT INTO transactions (date, document_date, amount, type, business_use_percent, category_name, is_deductible, payment_status) VALUES (?, ?, 80, 'expense', 100, 'Software', 1, 'to_pay')"
    )
    .run(date, date)
  return result.lastInsertRowid as number
}

test('trash: invoice delete+restore preserves items and time-entry links across a DB reopen', async () => {
  await withBooks(async ({ db, folder, dbPath }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { invoiceId, itemId } = seedInvoiceWithItem(db, customerId)
    const timeEntryId = seedTimeEntry(db, invoiceId)

    const trash = createTrashService({ db, folder })
    const { batchId } = trash.deleteInvoice(invoiceId)

    assert.notEqual(
      (
        db.prepare('SELECT deleted_at FROM invoices WHERE id = ?').get(invoiceId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null
    )
    assert.equal(
      (
        db.prepare('SELECT billed_invoice_id FROM time_entries WHERE id = ?').get(timeEntryId) as {
          billed_invoice_id: number | null
        }
      ).billed_invoice_id,
      null
    )

    db.close()
    const reopened = new Database(dbPath)
    reopened.pragma('foreign_keys = ON')
    const trashAfterReopen = createTrashService({ db: reopened, folder })
    const result = trashAfterReopen.restore(batchId)

    assert.deepEqual(result, { restored: true })
    assert.equal(
      (
        reopened.prepare('SELECT deleted_at FROM invoices WHERE id = ?').get(invoiceId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null
    )
    assert.equal(
      (
        reopened.prepare('SELECT deleted_at FROM invoice_items WHERE id = ?').get(itemId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null
    )
    assert.equal(
      (
        reopened
          .prepare('SELECT billed_invoice_id FROM time_entries WHERE id = ?')
          .get(timeEntryId) as { billed_invoice_id: number | null }
      ).billed_invoice_id,
      invoiceId
    )
    reopened.close()
  })
})

test('trash: restoring an invoice never revives a line item that was independently deleted first', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { invoiceId } = seedInvoiceWithItem(db, customerId)

    // A second line, independently deleted BEFORE the invoice itself is trashed.
    const staleItemResult = db
      .prepare(
        "INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, deleted_at) VALUES (?, 'Alte Position', 1, 20, CURRENT_TIMESTAMP)"
      )
      .run(invoiceId)
    const staleItemId = staleItemResult.lastInsertRowid as number

    const trash = createTrashService({ db, folder })
    const { batchId } = trash.deleteInvoice(invoiceId)
    const result = trash.restore(batchId)

    assert.deepEqual(result, { restored: true })
    assert.notEqual(
      (
        db.prepare('SELECT deleted_at FROM invoice_items WHERE id = ?').get(staleItemId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null,
      'a line deleted before the invoice batch must stay deleted'
    )
  })
})

test('trash: restoring an invoice does not steal a time entry re-billed onto a different invoice', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { invoiceId: firstInvoiceId } = seedInvoiceWithItem(db, customerId)
    const timeEntryId = seedTimeEntry(db, firstInvoiceId)

    const trash = createTrashService({ db, folder })
    const { batchId } = trash.deleteInvoice(firstInvoiceId)

    // While the first invoice sits in trash, the now-unbilled entry gets billed elsewhere.
    const { invoiceId: secondInvoiceId } = seedInvoiceWithItem(db, customerId, {
      status: 'sent'
    })
    db.prepare('UPDATE time_entries SET billed_invoice_id = ? WHERE id = ?').run(
      secondInvoiceId,
      timeEntryId
    )

    const result = trash.restore(batchId)
    assert.deepEqual(result, { restored: true })
    assert.equal(
      (
        db.prepare('SELECT billed_invoice_id FROM time_entries WHERE id = ?').get(timeEntryId) as {
          billed_invoice_id: number | null
        }
      ).billed_invoice_id,
      secondInvoiceId,
      'restoring the original invoice must not steal the link back'
    )
  })
})

test('trash: cannot delete a paid invoice; can delete and restore a cancelled one', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const paid = seedInvoiceWithItem(db, customerId, { status: 'paid' })
    const cancelled = seedInvoiceWithItem(db, customerId, { status: 'cancelled' })

    const trash = createTrashService({ db, folder })
    assert.throws(() => trash.deleteInvoice(paid.invoiceId), /Zahlung|zuerst/i)

    const { batchId } = trash.deleteInvoice(cancelled.invoiceId)
    const result = trash.restore(batchId)
    assert.deepEqual(result, { restored: true })
    assert.equal(
      (
        db.prepare('SELECT status FROM invoices WHERE id = ?').get(cancelled.invoiceId) as {
          status: string
        }
      ).status,
      'cancelled'
    )
  })
})

test('trash: restore blocks and changes nothing when the invoice customer no longer exists', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { invoiceId } = seedInvoiceWithItem(db, customerId)

    const trash = createTrashService({ db, folder })
    const { batchId } = trash.deleteInvoice(invoiceId)

    db.prepare('UPDATE customers SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(customerId)

    const result = trash.restore(batchId)
    assert.equal(result.restored, false)
    assert.notEqual(
      (
        db.prepare('SELECT deleted_at FROM invoices WHERE id = ?').get(invoiceId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null,
      'a blocked restore must leave the invoice deleted, not half-restored'
    )
  })
})

test('trash: restore is blocked for an invoice whose year is closed', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { invoiceId } = seedInvoiceWithItem(db, customerId, { date: '2025-06-01' })

    const trash = createTrashService({ db, folder })
    const { batchId } = trash.deleteInvoice(invoiceId)

    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2025, 1, '{}')"
    ).run()

    const result = trash.restore(batchId)
    assert.equal(result.restored, false)
    assert.match((result as { restored: false; reason: string }).reason, /2025|abgeschlossen/i)
  })
})

test('trash: deleting an expense in a closed year is rejected', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const expenseId = seedExpense(db, '2025-06-01')
    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2025, 1, '{}')"
    ).run()

    const trash = createTrashService({ db, folder })
    assert.throws(() => trash.deleteTransaction(expenseId), /2025|abgeschlossen/i)
  })
})

test('trash: deleting a capital-expenditure transaction cascades to its linked asset, and restore brings both back', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const txResult = db
      .prepare(
        "INSERT INTO transactions (date, document_date, amount, type, business_use_percent, is_deductible, payment_status) VALUES ('2026-05-01', '2026-05-01', 2000, 'capital_expenditure', 100, 0, 'paid')"
      )
      .run()
    const txId = txResult.lastInsertRowid as number
    const assetResult = db
      .prepare(
        "INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years, purchase_transaction_id) VALUES ('Laptop', 2000, '2026-05-01', 3, ?)"
      )
      .run(txId)
    const assetId = assetResult.lastInsertRowid as number

    const trash = createTrashService({ db, folder })
    const { batchId } = trash.deleteTransaction(txId)

    assert.notEqual(
      (
        db.prepare('SELECT deleted_at FROM assets WHERE id = ?').get(assetId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null,
      'the linked asset must be trashed along with its purchase transaction'
    )

    const result = trash.restore(batchId)
    assert.deepEqual(result, { restored: true })
    assert.equal(
      (
        db.prepare('SELECT deleted_at FROM transactions WHERE id = ?').get(txId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null
    )
    assert.equal(
      (
        db.prepare('SELECT deleted_at FROM assets WHERE id = ?').get(assetId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null
    )
  })
})

test('trash: an asset created by a purchase cannot be deleted directly; a historical asset can', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const txResult = db
      .prepare(
        "INSERT INTO transactions (date, document_date, amount, type, business_use_percent, is_deductible, payment_status) VALUES ('2026-05-01', '2026-05-01', 2000, 'capital_expenditure', 100, 0, 'paid')"
      )
      .run()
    const txId = txResult.lastInsertRowid as number
    const purchasedAssetResult = db
      .prepare(
        "INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years, purchase_transaction_id) VALUES ('Laptop', 2000, '2026-05-01', 3, ?)"
      )
      .run(txId)
    const purchasedAssetId = purchasedAssetResult.lastInsertRowid as number

    const historicalAssetResult = db
      .prepare(
        "INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years) VALUES ('Alter Drucker', 300, '2018-01-01', 5)"
      )
      .run()
    const historicalAssetId = historicalAssetResult.lastInsertRowid as number

    const trash = createTrashService({ db, folder })
    assert.throws(() => trash.deleteAsset(purchasedAssetId), /Kauf-Buchung|Buchung löschen/)

    const { batchId } = trash.deleteAsset(historicalAssetId)
    const result = trash.restore(batchId)
    assert.deepEqual(result, { restored: true })
  })
})

test('trash: customer and time entry delete/restore round-trip', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const timeEntryId = seedTimeEntry(db)

    const trash = createTrashService({ db, folder })
    const customerBatch = trash.deleteCustomer(customerId)
    const timeEntryBatch = trash.deleteTimeEntry(timeEntryId)

    assert.deepEqual(trash.restore(customerBatch.batchId), { restored: true })
    assert.deepEqual(trash.restore(timeEntryBatch.batchId), { restored: true })
    assert.equal(
      (
        db.prepare('SELECT deleted_at FROM customers WHERE id = ?').get(customerId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null
    )
    assert.equal(
      (
        db.prepare('SELECT deleted_at FROM time_entries WHERE id = ?').get(timeEntryId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null
    )
  })
})

test('trash: restoring the same batch twice fails the second time without error', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const customerId = seedCustomer(db)
    const { batchId } = createTrashService({ db, folder }).deleteCustomer(customerId)
    const trash = createTrashService({ db, folder })

    assert.deepEqual(trash.restore(batchId), { restored: true })
    const second = trash.restore(batchId)
    assert.equal(second.restored, false)
  })
})

test('trash: template delete preserves original bytes in hidden trash and restore is byte-identical', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const templatesDir = join(folder, '.app', 'templates')
    const { mkdirSync } = await import('node:fs')
    mkdirSync(templatesDir, { recursive: true })
    const templatePath = join(templatesDir, 'vorlage.json')
    const original = Buffer.from('{"schemaVersion":1,"kind":"invoice-template","name":"Vorlage"}')
    writeFileSync(templatePath, original)

    const trash = createTrashService({ db, folder })
    const { batchId } = trash.deleteTemplate('vorlage.json')
    assert.equal(existsSync(templatePath), false)

    const result = trash.restore(batchId)
    assert.deepEqual(result, { restored: true })
    assert.equal(existsSync(templatePath), true)
    assert.deepEqual(readFileSync(templatePath), original)
  })
})

test('trash: template restore is blocked without deleting the backup when a same-named template already exists', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const templatesDir = join(folder, '.app', 'templates')
    const { mkdirSync } = await import('node:fs')
    mkdirSync(templatesDir, { recursive: true })
    const templatePath = join(templatesDir, 'vorlage.json')
    writeFileSync(templatePath, Buffer.from('{"name":"Original"}'))

    const trash = createTrashService({ db, folder })
    const { batchId } = trash.deleteTemplate('vorlage.json')

    // A new template with the same file name gets created while the old one sits in trash.
    writeFileSync(templatePath, Buffer.from('{"name":"Neu"}'))

    const result = trash.restore(batchId)
    assert.equal(result.restored, false)
    assert.deepEqual(readFileSync(templatePath), Buffer.from('{"name":"Neu"}'))
  })
})

test('trash: list surfaces pre-existing (legacy) soft-deleted rows without a batch, restoring only the bare row', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const legacyExpenseId = seedExpense(db, '2025-01-01')
    db.prepare('UPDATE transactions SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(
      legacyExpenseId
    )

    const trash = createTrashService({ db, folder })
    const items = trash.list()
    const legacyItem = items.find((item) => item.entityId === String(legacyExpenseId))
    assert.ok(legacyItem, 'the legacy deleted row must appear in the trash listing')
    assert.equal(legacyItem?.legacy, true)

    const result = trash.restore(legacyItem!.batchId)
    assert.deepEqual(result, { restored: true })
    assert.equal(
      (
        db.prepare('SELECT deleted_at FROM transactions WHERE id = ?').get(legacyExpenseId) as {
          deleted_at: string | null
        }
      ).deleted_at,
      null
    )
  })
})

test('trash: list does not double-count an entity that already has a tracked batch', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const expenseId = seedExpense(db)
    const trash = createTrashService({ db, folder })
    trash.deleteTransaction(expenseId)

    const matches = trash.list().filter((item) => item.entityId === String(expenseId))
    assert.equal(matches.length, 1)
    assert.notEqual(matches[0].legacy, true)
  })
})

test('trash: list carries the amount and, for bookings, the booking type', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const expenseId = seedExpense(db)
    const customerId = seedCustomer(db)
    const trash = createTrashService({ db, folder })
    trash.deleteTransaction(expenseId)
    trash.deleteCustomer(customerId)

    const items = trash.list()
    const expense = items.find((item) => item.kind === 'transaction')
    assert.equal(expense?.amount, 80)
    assert.equal(expense?.transactionType, 'expense')
    assert.equal(expense?.label, 'Buchung')
    const customer = items.find((item) => item.kind === 'customer')
    assert.equal(customer?.amount, null)
    assert.equal(customer?.transactionType, null)
  })
})

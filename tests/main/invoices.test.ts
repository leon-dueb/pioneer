import assert from 'node:assert/strict'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { nextInvoiceNumber } from '../../src/main/lib/invoice-utils'

test('nextInvoiceNumber allocates correctly past 999 (numeric, not lexicographic, ordering)', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    db.prepare("INSERT INTO customers (id, name) VALUES (1, 'Kunde')").run()
    db.prepare(
      "INSERT INTO invoices (number, customer_id, date) VALUES ('INV-2026-999', 1, '2026-01-01')"
    ).run()

    // A lexicographic ORDER BY number DESC would pick '999' as "greatest" over '1000'
    // ('1' < '9' as the first differing character), so allocate 1000 first...
    assert.equal(nextInvoiceNumber(db, 2026), 'INV-2026-1000')

    db.prepare(
      "INSERT INTO invoices (number, customer_id, date) VALUES ('INV-2026-1000', 1, '2026-01-02')"
    ).run()

    // ...and then must not collide back down to '1000' again on the next call.
    assert.equal(nextInvoiceNumber(db, 2026), 'INV-2026-1001')
  })
})

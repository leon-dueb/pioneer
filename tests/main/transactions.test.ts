import assert from 'node:assert/strict'
import type Database from 'better-sqlite3'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import {
  countTransactionsInCategory,
  createTransaction,
  updateTransaction
} from '../../src/main/services/transactions'
import type { TransactionCreateInput } from '../../src/shared/contracts'

function booking(overrides: Partial<TransactionCreateInput> = {}): TransactionCreateInput {
  return {
    date: '2026-03-05',
    amount: 500,
    type: 'private_einlage',
    business_use_percent: 100,
    category_name: null,
    is_deductible: 1,
    account_name: 'Geschäftskonto',
    account_type: 'business',
    invoice_id: null,
    project_id: null,
    description: 'Einlage',
    notes: null,
    file_path: null,
    ocr_raw: null,
    payment_status: null,
    ...overrides
  }
}

function closeYear(db: Database.Database, year: number): void {
  db.prepare("INSERT INTO year_end_reports (year, revision, payload_json) VALUES (?, 1, '{}')").run(
    year
  )
}

function idOf(row: unknown): number {
  return (row as { id: number }).id
}

test('transactions: creating a booking dated in a closed year is refused', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    closeYear(db, 2025)
    assert.throws(
      () => createTransaction(db, booking({ date: '2025-12-31' })),
      /2025 ist abgeschlossen/
    )
    assert.throws(
      () => createTransaction(db, booking({ date: '2025-06-01', type: 'income' })),
      /2025 ist abgeschlossen/
    )
    const count = db.prepare('SELECT COUNT(*) AS n FROM transactions').get() as { n: number }
    assert.equal(count.n, 0)

    const created = createTransaction(db, booking({ date: '2026-01-02' })) as { date: string }
    assert.equal(created.date, '2026-01-02')
  })
})

test('transactions: updating is refused when the booking’s year or its new year is closed', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    const inClosed = idOf(createTransaction(db, booking({ date: '2025-11-15' })))
    const inOpen = idOf(createTransaction(db, booking({ date: '2026-02-01' })))
    closeYear(db, 2025)

    // Editing a booking in the closed year, any field, even only the note or receipt link.
    assert.throws(() => updateTransaction(db, inClosed, { amount: 900 }), /2025 ist abgeschlossen/)
    assert.throws(() => updateTransaction(db, inClosed, { notes: 'x' }), /2025 ist abgeschlossen/)
    // Moving it out of the closed year.
    assert.throws(
      () => updateTransaction(db, inClosed, { date: '2026-01-10' }),
      /2025 ist abgeschlossen/
    )
    // Moving an open booking into the closed year.
    assert.throws(
      () => updateTransaction(db, inOpen, { date: '2025-12-01' }),
      /2025 ist abgeschlossen/
    )

    const rows = db.prepare('SELECT date, amount, notes FROM transactions ORDER BY id').all()
    assert.deepEqual(rows, [
      { date: '2025-11-15', amount: 500, notes: null },
      { date: '2026-02-01', amount: 500, notes: null }
    ])

    // Edits within the open year still work.
    const updated = updateTransaction(db, inOpen, { amount: 750, date: '2026-03-01' }) as {
      amount: number
      date: string
    }
    assert.equal(updated.amount, 750)
    assert.equal(updated.date, '2026-03-01')
  })
})

test('transactions: an expense whose document year is closed can’t be edited through the generic update', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    // Billed in December 2025, paid in January 2026: the row's date is open, its document year is not.
    const id = Number(
      db
        .prepare(
          `INSERT INTO transactions (date, document_date, amount, type, business_use_percent,
             category_name, is_deductible, payment_status)
           VALUES ('2026-01-10', '2025-12-20', 120, 'expense', 100, 'Software', 1, 'paid')`
        )
        .run().lastInsertRowid
    )
    closeYear(db, 2025)
    assert.throws(
      () => updateTransaction(db, id, { file_path: '2025/REC/REC-2025-001_Beleg.pdf' }),
      /2025 ist abgeschlossen/
    )
  })
})

test('transactions: countTransactionsInCategory counts the live bookings with that exact name', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    const insert = db.prepare(
      `INSERT INTO transactions (date, amount, type, business_use_percent, category_name, is_deductible, deleted_at)
       VALUES ('2026-01-10', 10, 'expense', 100, ?, 1, ?)`
    )
    insert.run('Software', null)
    insert.run('Software', null)
    insert.run('Software', '2026-02-01 10:00:00')
    insert.run('Reisen', null)
    assert.equal(countTransactionsInCategory(db, 'Software'), 2)
    assert.equal(countTransactionsInCategory(db, 'Reisen'), 1)
    assert.equal(countTransactionsInCategory(db, 'software'), 0)
    assert.equal(countTransactionsInCategory(db, 'Büro'), 0)
  })
})

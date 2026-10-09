import assert from 'node:assert/strict'
import type Database from 'better-sqlite3'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { sellAsset } from '../../src/main/services/assets'

const account = (): { name: string; type: 'business' } => ({
  name: 'Geschäftskonto',
  type: 'business'
})

function seedAsset(db: Database.Database): number {
  return Number(
    db
      .prepare(
        "INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years) VALUES ('Laptop', 3000, '2025-05-01', 3)"
      )
      .run().lastInsertRowid
  )
}

function incomeCount(db: Database.Database): number {
  return (
    db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'income'").get() as {
      n: number
    }
  ).n
}

test('assets: selling for a price books the proceeds as linked income', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    const id = seedAsset(db)
    const sold = sellAsset(db, id, '2026-06-30', 800, account)
    assert.equal(sold.status, 'sold')
    assert.equal(sold.sold_at, '2026-06-30')
    assert.equal(sold.sale_price, 800)
    const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(sold.transaction_id) as {
      amount: number
      type: string
      description: string
      account_name: string
    }
    assert.equal(tx.amount, 800)
    assert.equal(tx.type, 'income')
    assert.equal(tx.description, 'Verkauf: Laptop')
    assert.equal(tx.account_name, 'Geschäftskonto')
  })
})

test('assets: retiring without a sale price books no CHF 0 income', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    const id = seedAsset(db)
    const retired = sellAsset(db, id, '2026-06-30', 0, () => {
      throw new Error('no account needed without proceeds')
    })
    assert.equal(retired.status, 'sold')
    assert.equal(retired.transaction_id, null)
    assert.equal(incomeCount(db), 0)
  })
})

test('assets: an asset retires only once, never before its purchase, never into a closed year', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    const id = seedAsset(db)
    assert.throws(() => sellAsset(db, id, '2025-04-30', 100, account), /vor dem Kaufdatum/)
    assert.throws(() => sellAsset(db, id, '2026-06-30', -1, account), /negativ/)

    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2026, 1, '{}')"
    ).run()
    assert.throws(() => sellAsset(db, id, '2026-06-30', 100, account), /2026 ist abgeschlossen/)

    sellAsset(db, id, '2027-01-15', 100, account)
    assert.throws(() => sellAsset(db, id, '2027-02-01', 100, account), /bereits ausgeschieden/)
    assert.equal(incomeCount(db), 1)
  })
})

function closeYear(db: Database.Database, year: number): void {
  db.prepare("INSERT INTO year_end_reports (year, revision, payload_json) VALUES (?, 1, '{}')").run(
    year
  )
}

test('assets: an asset bought in a closed year can be sold in an open year', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    const id = seedAsset(db) // bought 2025-05-01
    closeYear(db, 2025)
    const sold = sellAsset(db, id, '2026-06-30', 500, account)
    assert.equal(sold.status, 'sold')
  })
})

test('assets: a sale is refused when the sale year or any later year is closed', async () => {
  await withBooks(({ db }) => {
    migrateDatabase(db)
    const id = seedAsset(db)
    closeYear(db, 2026)
    assert.throws(() => sellAsset(db, id, '2026-03-31', 500, account), /2026 ist abgeschlossen/)
    // A 2025 sale would take the asset off the finalised 2026's books.
    assert.throws(() => sellAsset(db, id, '2025-11-30', 500, account), /2026 ist abgeschlossen/)
    const unchanged = db.prepare('SELECT status FROM assets WHERE id = ?').get(id) as {
      status: string
    }
    assert.equal(unchanged.status, 'active')
    assert.equal(incomeCount(db), 0)
  })
})

import assert from 'node:assert/strict'
import type Database from 'better-sqlite3'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'

function createHistoricalFixture(db: Database.Database, version: number): void {
  db.exec(CORE_V1)
  db.exec(`INSERT INTO customers (id, name) VALUES (101, 'Legacy ${version}');
    INSERT INTO invoices (id, number, customer_id, date) VALUES (201, 'INV-${version}', 101, '2026-01-01');
    INSERT INTO transactions (id, date, amount, type, account_type) VALUES (301, '2026-01-02', 12.5, 'income', 'business');
    INSERT INTO assets (id, name, purchase_price, purchase_date, useful_life_years) VALUES (401, 'Legacy asset', 12.5, '2026-01-02', 3);`)
  if (version >= 2) db.exec('ALTER TABLE assets ADD COLUMN file_path TEXT')
  if (version >= 3) db.exec(`CREATE INDEX idx_transactions_type ON transactions(type);
    CREATE INDEX idx_transactions_deleted_at ON transactions(deleted_at);
    CREATE INDEX idx_assets_status_deleted ON assets(status, deleted_at);`)
  if (version >= 4) db.exec(`ALTER TABLE transactions ADD COLUMN payment_status TEXT
    CHECK(payment_status IN ('paid', 'to_pay', 'overdue'))`)
  if (version >= 5) db.exec("UPDATE transactions SET account_name = 'Geschäftskonto' WHERE id = 301")
  if (version >= 6) db.exec('ALTER TABLE invoices ADD COLUMN description TEXT')
  if (version >= 7) db.exec(TIME_ENTRIES)
  if (version >= 8) db.exec(FINAL_INDEXES)
  db.pragma(`user_version = ${version}`)
}

function assertMigratedFixture(db: Database.Database, version: number): void {
  assert.equal(db.pragma('user_version', { simple: true }), 8)
  assert.deepEqual(db.prepare('SELECT id, name FROM customers WHERE id = 101').get(), { id: 101, name: `Legacy ${version}` })
  assert.deepEqual(db.prepare('SELECT id, number FROM invoices WHERE id = 201').get(), { id: 201, number: `INV-${version}` })
  assert.deepEqual(db.prepare('SELECT id, amount FROM transactions WHERE id = 301').get(), { id: 301, amount: 12.5 })
  assert.deepEqual(db.prepare('SELECT id, name FROM assets WHERE id = 401').get(), { id: 401, name: 'Legacy asset' })
  assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
  assert.deepEqual(db.pragma('foreign_key_check'), [])
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'time_entries'").get().n, 1)
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pragma_index_list('time_entries') WHERE name = 'idx_time_entries_date_deleted'").get().n, 1)
}

test('migrations upgrade genuine historical v1-v8 fixtures without losing sentinel rows', async () => {
  for (const version of [1, 2, 3, 4, 5, 6, 7, 8]) {
    await withBooks(({ db }) => {
      createHistoricalFixture(db, version)
      migrateDatabase(db)
      assertMigratedFixture(db, version)
    })
  }
})

test('migrations recover an interrupted initial schema with user_version zero without overwriting rows', async () => {
  await withBooks(({ db }) => {
    createHistoricalFixture(db, 0)
    migrateDatabase(db)
    assertMigratedFixture(db, 0)
  })
})

const CORE_V1 = `
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, phone TEXT, street TEXT, street_number TEXT, zip TEXT, city TEXT, country TEXT DEFAULT 'CH', notes TEXT, is_active INTEGER DEFAULT 1, created_at TIMESTAMP, deleted_at TIMESTAMP);
CREATE TABLE invoices (id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES customers(id), date DATE NOT NULL, due_date DATE, status TEXT DEFAULT 'draft', total REAL NOT NULL DEFAULT 0, currency TEXT DEFAULT 'CHF', notes TEXT, pdf_path TEXT, project_id TEXT, created_at TIMESTAMP, deleted_at TIMESTAMP);
CREATE TABLE invoice_items (id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL REFERENCES invoices(id), description TEXT NOT NULL, quantity REAL DEFAULT 1, unit TEXT, unit_price REAL NOT NULL, created_at TIMESTAMP, deleted_at TIMESTAMP);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, date DATE NOT NULL, amount REAL NOT NULL, type TEXT NOT NULL, business_use_percent INTEGER DEFAULT 100, category_name TEXT, is_deductible INTEGER DEFAULT 1, account_name TEXT, account_type TEXT, invoice_id INTEGER REFERENCES invoices(id), project_id TEXT, description TEXT, notes TEXT, file_path TEXT, ocr_raw TEXT, created_at TIMESTAMP, deleted_at TIMESTAMP);
CREATE TABLE assets (id INTEGER PRIMARY KEY, name TEXT NOT NULL, purchase_price REAL NOT NULL, purchase_date DATE NOT NULL, useful_life_years INTEGER NOT NULL, business_use_percent INTEGER DEFAULT 100, description TEXT, status TEXT DEFAULT 'active', sold_at DATE, sale_price REAL, transaction_id INTEGER REFERENCES transactions(id), created_at TIMESTAMP, deleted_at TIMESTAMP);
CREATE TABLE year_end_snapshots (year INTEGER PRIMARY KEY, bank_balance REAL NOT NULL DEFAULT 0, receivables_end REAL, supplier_payables REAL NOT NULL DEFAULT 0, finalized_at TIMESTAMP, notes TEXT);
CREATE INDEX idx_invoices_status ON invoices(status); CREATE INDEX idx_invoices_customer ON invoices(customer_id);
CREATE INDEX idx_transactions_date ON transactions(date); CREATE INDEX idx_transactions_invoice ON transactions(invoice_id);`

const TIME_ENTRIES = `CREATE TABLE time_entries (id INTEGER PRIMARY KEY, date DATE NOT NULL, project_id TEXT, minutes INTEGER NOT NULL, note TEXT, billed_invoice_id INTEGER REFERENCES invoices(id), created_at TIMESTAMP, deleted_at TIMESTAMP);
CREATE INDEX idx_time_entries_date ON time_entries(date); CREATE INDEX idx_time_entries_project ON time_entries(project_id); CREATE INDEX idx_time_entries_billed_invoice ON time_entries(billed_invoice_id);`

const FINAL_INDEXES = `CREATE INDEX idx_transactions_date_deleted ON transactions(date, deleted_at);
CREATE INDEX idx_transactions_invoice_deleted ON transactions(invoice_id, deleted_at);
CREATE INDEX idx_invoices_date_deleted ON invoices(date, deleted_at);
CREATE INDEX idx_invoices_status_deleted ON invoices(status, deleted_at);
CREATE INDEX idx_time_entries_date_deleted ON time_entries(date, deleted_at);`

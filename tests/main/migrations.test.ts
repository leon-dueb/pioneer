import assert from 'node:assert/strict'
import type Database from 'better-sqlite3'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import {
  assertInvoiceSource,
  validateImportIncomeInput,
  validateSaveExpenseInput,
  validateSaveInvoiceInput
} from '../../src/main/lib/validation'

function createHistoricalFixture(db: Database.Database, version: number): void {
  db.exec(CORE_V1)
  db.exec(`INSERT INTO customers (id, name) VALUES (101, 'Legacy ${version}');
    INSERT INTO invoices (id, number, customer_id, date) VALUES (201, 'INV-${version}', 101, '2026-01-01');
    INSERT INTO transactions (id, date, amount, type, account_type) VALUES (301, '2026-01-02', 12.5, 'income', 'business');
    INSERT INTO assets (id, name, purchase_price, purchase_date, useful_life_years) VALUES (401, 'Legacy asset', 12.5, '2026-01-02', 3);`)
  if (version >= 2) db.exec('ALTER TABLE assets ADD COLUMN file_path TEXT')
  if (version >= 3)
    db.exec(`CREATE INDEX idx_transactions_type ON transactions(type);
    CREATE INDEX idx_transactions_deleted_at ON transactions(deleted_at);
    CREATE INDEX idx_assets_status_deleted ON assets(status, deleted_at);`)
  if (version >= 4)
    db.exec(`ALTER TABLE transactions ADD COLUMN payment_status TEXT
    CHECK(payment_status IN ('paid', 'to_pay', 'overdue'))`)
  if (version >= 5)
    db.exec("UPDATE transactions SET account_name = 'Geschäftskonto' WHERE id = 301")
  if (version >= 6) db.exec('ALTER TABLE invoices ADD COLUMN description TEXT')
  if (version >= 7) db.exec(TIME_ENTRIES)
  if (version >= 8) db.exec(FINAL_INDEXES)
  db.pragma(`user_version = ${version}`)
}

function assertMigratedFixture(db: Database.Database, version: number): void {
  assert.equal(db.pragma('user_version', { simple: true }), 10)
  assert.deepEqual(db.prepare('SELECT id, name FROM customers WHERE id = 101').get(), {
    id: 101,
    name: `Legacy ${version}`
  })
  assert.deepEqual(db.prepare('SELECT id, number FROM invoices WHERE id = 201').get(), {
    id: 201,
    number: `INV-${version}`
  })
  assert.deepEqual(db.prepare('SELECT id, amount FROM transactions WHERE id = 301').get(), {
    id: 301,
    amount: 12.5
  })
  assert.deepEqual(db.prepare('SELECT id, name FROM assets WHERE id = 401').get(), {
    id: 401,
    name: 'Legacy asset'
  })
  assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
  assert.deepEqual(db.pragma('foreign_key_check'), [])
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'time_entries'"
      )
      .get().n,
    1
  )
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM pragma_index_list('time_entries') WHERE name = 'idx_time_entries_date_deleted'"
      )
      .get().n,
    1
  )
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

test('migrations v9 preserve legacy financial rows, PDFs, and finalised snapshots', async () => {
  await withBooks(({ db }) => {
    createHistoricalFixture(db, 8)
    db.exec(`
      INSERT INTO invoices (id, number, customer_id, date, total, pdf_path, deleted_at)
      VALUES (202, 'INV-PDF', 101, '2025-12-31', 99.95, '2025/INV/INV-PDF.pdf', '2026-01-01');
      INSERT INTO transactions (id, date, amount, type, invoice_id, payment_status, deleted_at)
      VALUES
        (302, '2025-12-30', 10.25, 'expense', NULL, NULL, NULL),
        (303, '2025-12-31', 20.50, 'expense', NULL, 'paid', NULL),
        (304, '2026-01-02', 30.75, 'expense', NULL, 'to_pay', NULL),
        (305, '2026-01-03', 40.00, 'expense', NULL, 'overdue', '2026-01-04'),
        (306, '2026-01-05', 99.95, 'income', 202, 'paid', NULL);
      INSERT INTO year_end_snapshots (year, bank_balance, receivables_end, supplier_payables, finalized_at, notes)
      VALUES (2025, 1234.56, 200, 300, '2026-01-10T10:00:00Z', 'already filed');
    `)

    migrateDatabase(db)

    assert.equal(db.pragma('user_version', { simple: true }), 10)
    assert.deepEqual(
      db
        .prepare(
          'SELECT id, date, document_date, due_date, payment_status, payment_date_inferred, amount, invoice_id, deleted_at FROM transactions WHERE id BETWEEN 302 AND 306 ORDER BY id'
        )
        .all(),
      [
        {
          id: 302,
          date: '2025-12-30',
          document_date: '2025-12-30',
          due_date: null,
          payment_status: 'paid',
          payment_date_inferred: 1,
          amount: 10.25,
          invoice_id: null,
          deleted_at: null
        },
        {
          id: 303,
          date: '2025-12-31',
          document_date: '2025-12-31',
          due_date: null,
          payment_status: 'paid',
          payment_date_inferred: 1,
          amount: 20.5,
          invoice_id: null,
          deleted_at: null
        },
        {
          id: 304,
          date: '2026-01-02',
          document_date: '2026-01-02',
          due_date: null,
          payment_status: 'to_pay',
          payment_date_inferred: 0,
          amount: 30.75,
          invoice_id: null,
          deleted_at: null
        },
        {
          id: 305,
          date: '2026-01-03',
          document_date: '2026-01-03',
          due_date: null,
          payment_status: 'overdue',
          payment_date_inferred: 0,
          amount: 40,
          invoice_id: null,
          deleted_at: '2026-01-04'
        },
        {
          id: 306,
          date: '2026-01-05',
          document_date: '2026-01-05',
          due_date: null,
          payment_status: 'paid',
          payment_date_inferred: 1,
          amount: 99.95,
          invoice_id: 202,
          deleted_at: null
        }
      ]
    )
    assert.deepEqual(
      db
        .prepare(
          'SELECT id, pdf_path, source, external_number, file_sha256, content_revision, pdf_revision, pdf_pending_path, pdf_pending_revision, deleted_at FROM invoices WHERE id = 202'
        )
        .get(),
      {
        id: 202,
        pdf_path: '2025/INV/INV-PDF.pdf',
        source: 'generated',
        external_number: null,
        file_sha256: null,
        content_revision: 1,
        pdf_revision: null,
        pdf_pending_path: null,
        pdf_pending_revision: null,
        deleted_at: '2026-01-01'
      }
    )
    assert.deepEqual(db.prepare('SELECT * FROM year_end_snapshots WHERE year = 2025').get(), {
      year: 2025,
      bank_balance: 1234.56,
      receivables_end: 200,
      supplier_payables: 300,
      finalized_at: '2026-01-10T10:00:00Z',
      notes: 'already filed'
    })
    assert.equal(
      db.prepare('SELECT COUNT(*) AS n FROM year_end_reports WHERE year = 2025').get().n,
      0
    )
    assert.equal(
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'deletion_batches'"
        )
        .get().n,
      1
    )
    migrateDatabase(db)
    assert.equal(db.pragma('user_version', { simple: true }), 10)
  })
})

test('migrations v9 roll back all schema changes when its body fails', async () => {
  await withBooks(({ db }) => {
    createHistoricalFixture(db, 8)
    assert.throws(
      () =>
        migrateDatabase(db, {
          afterV9Mutations: () => {
            throw new Error('injected v9 failure')
          }
        }),
      /injected v9 failure/
    )
    assert.equal(db.pragma('user_version', { simple: true }), 8)
    assert.equal(
      db
        .prepare("SELECT COUNT(*) AS n FROM pragma_table_info('invoices') WHERE name = 'source'")
        .get().n,
      0
    )
    assert.equal(
      db.prepare('SELECT payment_status FROM transactions WHERE id = 301').get().payment_status,
      null
    )
    assert.equal(
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'deletion_batches'"
        )
        .get().n,
      0
    )
    assert.equal(
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'idx_year_end_reports_one_active'"
        )
        .get().n,
      0
    )
    migrateDatabase(db)
    assert.equal(db.pragma('user_version', { simple: true }), 10)
    assert.equal(
      db.prepare('SELECT payment_status FROM transactions WHERE id = 301').get().payment_status,
      'paid'
    )
  })
})

test('migrations v10 adds assets.purchase_transaction_id without disturbing the existing sale-transaction link', async () => {
  await withBooks(({ db }) => {
    createHistoricalFixture(db, 8)
    db.exec(`
      INSERT INTO transactions (id, date, amount, type, account_type) VALUES (307, '2026-02-01', 500, 'income', 'business');
      UPDATE assets SET status = 'sold', sold_at = '2026-02-01', sale_price = 500, transaction_id = 307 WHERE id = 401;
    `)

    migrateDatabase(db)

    assert.equal(
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM pragma_table_info('assets') WHERE name = 'purchase_transaction_id'"
        )
        .get().n,
      1
    )
    assert.deepEqual(
      db
        .prepare('SELECT id, transaction_id, purchase_transaction_id FROM assets WHERE id = 401')
        .get(),
      { id: 401, transaction_id: 307, purchase_transaction_id: null }
    )
  })
})

test('migrations contract validation rejects invalid dates, amounts, percentages, sources, and unconfirmed CHF imports', () => {
  assert.throws(
    () =>
      validateSaveExpenseInput({
        document_date: '2026-02-30',
        due_date: null,
        amount: 10,
        description: 'Bill',
        category_name: 'Office',
        business_use_percent: 100,
        project_id: null,
        notes: null,
        payment: null
      }),
    /valid calendar date/
  )
  assert.throws(
    () =>
      validateSaveExpenseInput({
        document_date: '2026-02-01',
        due_date: null,
        amount: Number.NaN,
        description: 'Bill',
        category_name: 'Office',
        business_use_percent: 100,
        project_id: null,
        notes: null,
        payment: null
      }),
    /finite positive amount/
  )
  assert.throws(
    () =>
      validateSaveExpenseInput({
        document_date: '2026-02-01',
        due_date: null,
        amount: 10,
        description: 'Bill',
        category_name: 'Office',
        business_use_percent: 101,
        project_id: null,
        notes: null,
        payment: null
      }),
    /between 1 and 100/
  )
  assert.throws(
    () =>
      validateImportIncomeInput({
        customer_id: 1,
        date: '2026-02-01',
        due_date: null,
        amount: 10,
        description: 'Import',
        external_number: null,
        pdf: { name: 'income.pdf', base64: 'JVBERi0=' },
        payment: null,
        confirmedChf: false
      }),
    /CHF confirmation/
  )
  assert.throws(() => assertInvoiceSource('manual' as never), /generated or imported/)
  assert.throws(
    () =>
      validateSaveInvoiceInput({
        customer_id: 0,
        date: '2026-02-01',
        due_date: null,
        description: 'Invoice',
        notes: null,
        project_id: null,
        items: [{ description: 'Work', quantity: 1, unit: null, unit_price: 10 }]
      }),
    /positive integer/
  )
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

import Database from 'better-sqlite3'
import path from 'node:path'
import { mkdirSync, existsSync, rmSync, copyFileSync, statSync } from 'node:fs'

let db: Database.Database | null = null
const LATEST_SCHEMA_VERSION = 8

function createPreMigrationBackup(dbPath: string, currentVersion: number): void {
  if (currentVersion >= LATEST_SCHEMA_VERSION) {
    return
  }

  if (!existsSync(dbPath)) {
    return
  }

  let shouldBackup = false
  try {
    shouldBackup = statSync(dbPath).size > 0
  } catch {
    shouldBackup = false
  }

  if (!shouldBackup) {
    return
  }

  const backupsDir = path.join(path.dirname(dbPath), 'backups')
  mkdirSync(backupsDir, { recursive: true })

  const now = new Date()
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-')
  const time = [
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0')
  ].join('')

  const backupName = `${stamp}_${time}_pre_migration_v${currentVersion}.db`
  const backupPath = path.join(backupsDir, backupName)
  copyFileSync(dbPath, backupPath)
}

/**
 * Initialize the SQLite database at {accountingFolder}/.app/accounting.db
 * Attempts WAL mode for performance; falls back to DELETE journaling for
 * cloud-synced or network filesystems (e.g. Synology Drive) that don't
 * support SQLite file locking.
 */
export function initDB(accountingFolder: string): void {
  const appDir = path.join(accountingFolder, '.app')
  mkdirSync(appDir, { recursive: true })

  const dbPath = path.join(appDir, 'accounting.db')

  // Remove stale WAL/SHM files before opening. On sync-on-demand cloud storage
  // (e.g. Synology Drive), these show up as undownloadable stubs that cause
  // SQLite to fail with "disk I/O error" when attempting WAL mode.
  // They are ephemeral coordination files — deleting them is always safe.
  for (const ext of ['-shm', '-wal']) {
    const stale = dbPath + ext
    if (existsSync(stale)) {
      try { rmSync(stale) } catch { /* best-effort */ }
    }
  }

  db = new Database(dbPath)

  try {
    db.pragma('journal_mode = WAL')
  } catch {
    // WAL mode fails on cloud-synced/network filesystems because they don't
    // support the file locking primitives SQLite requires. DELETE journaling
    // uses a single .db file and works reliably on any filesystem.
    db.pragma('journal_mode = DELETE')
  }
  db.pragma('foreign_keys = ON')

  const currentVersion = db.pragma('user_version', { simple: true }) as number
  createPreMigrationBackup(dbPath, currentVersion)

  migrate(db)
}

/**
 * Get the active database instance. Throws if not initialized.
 */
export function getDB(): Database.Database {
  if (!db) throw new Error('Database not initialized. Call initDB() first.')
  return db
}

/**
 * Close the database connection gracefully.
 */
export function closeDB(): void {
  if (db) {
    db.close()
    db = null
  }
}

// ─── Migrations ──────────────────────────────────────────────────

function migrate(db: Database.Database): void {
  const version = db.pragma('user_version', { simple: true }) as number

  if (version < 1) {
    db.exec(SCHEMA_V1)
    db.pragma('user_version = 1')
  }

  if (version < 2) {
    db.exec(`ALTER TABLE assets ADD COLUMN file_path TEXT`)
    db.pragma('user_version = 2')
  }

  if (version < 3) {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
      CREATE INDEX IF NOT EXISTS idx_transactions_deleted_at ON transactions(deleted_at);
      CREATE INDEX IF NOT EXISTS idx_assets_status_deleted ON assets(status, deleted_at);
    `)
    db.pragma('user_version = 3')
  }

  if (version < 4) {
    db.exec(`
      ALTER TABLE transactions ADD COLUMN payment_status TEXT
        CHECK(payment_status IN ('paid', 'to_pay', 'overdue'));
    `)
    db.pragma('user_version = 4')
  }

  if (version < 5) {
    db.exec(`
      UPDATE transactions
        SET account_name = 'Geschäftskonto'
        WHERE account_type = 'business' AND deleted_at IS NULL;
      UPDATE transactions
        SET account_name = 'Privatkonto'
        WHERE account_type = 'private' AND deleted_at IS NULL;
    `)
    db.pragma('user_version = 5')
  }

  if (version < 6) {
    db.exec(`ALTER TABLE invoices ADD COLUMN description TEXT`)
    db.pragma('user_version = 6')
  }

  if (version < 7) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS time_entries (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        date              DATE NOT NULL,
        project_id        TEXT,
        minutes           INTEGER NOT NULL CHECK(minutes > 0),
        note              TEXT,
        billed_invoice_id INTEGER REFERENCES invoices(id),
        created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        deleted_at        TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_time_entries_date ON time_entries(date);
      CREATE INDEX IF NOT EXISTS idx_time_entries_project ON time_entries(project_id);
      CREATE INDEX IF NOT EXISTS idx_time_entries_billed_invoice ON time_entries(billed_invoice_id);
    `)
    db.pragma('user_version = 7')
  }

  if (version < 8) {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_transactions_date_deleted ON transactions(date, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_transactions_invoice_deleted ON transactions(invoice_id, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_invoices_date_deleted ON invoices(date, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_invoices_status_deleted ON invoices(status, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_time_entries_date_deleted ON time_entries(date, deleted_at);
    `)
    db.pragma('user_version = 8')
  }
}

// ─── Schema v1 (embedded from docs/DB_SCHEMA.sql) ───────────────

const SCHEMA_V1 = `
---------------------------------------------------------------------
-- CUSTOMERS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  email          TEXT,
  phone          TEXT,
  street         TEXT,
  street_number  TEXT,
  zip            TEXT,
  city           TEXT,
  country        TEXT DEFAULT 'CH',
  notes          TEXT,
  is_active      INTEGER DEFAULT 1 CHECK(is_active IN (0, 1)),
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at     TIMESTAMP
);

---------------------------------------------------------------------
-- INVOICES
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoices (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  number       TEXT NOT NULL UNIQUE,
  customer_id  INTEGER NOT NULL REFERENCES customers(id),
  date         DATE NOT NULL,
  due_date     DATE,
  status       TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'sent', 'paid', 'cancelled')),
  total        REAL NOT NULL DEFAULT 0.0,
  currency     TEXT DEFAULT 'CHF',
  notes        TEXT,
  pdf_path     TEXT,
  project_id   TEXT,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_date_deleted ON invoices(date, deleted_at);
CREATE INDEX IF NOT EXISTS idx_invoices_status_deleted ON invoices(status, deleted_at);

---------------------------------------------------------------------
-- INVOICE ITEMS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoice_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id   INTEGER NOT NULL REFERENCES invoices(id),
  description  TEXT NOT NULL,
  quantity     REAL DEFAULT 1,
  unit         TEXT,
  unit_price   REAL NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMP
);

---------------------------------------------------------------------
-- TRANSACTIONS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  date                 DATE NOT NULL,
  amount               REAL NOT NULL,
  type                 TEXT NOT NULL CHECK(type IN (
    'income',
    'expense',
    'capital_expenditure',
    'private_einlage',
    'private_entnahme'
  )),
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  category_name        TEXT,
  is_deductible        INTEGER DEFAULT 1 CHECK(is_deductible IN (0, 1)),
  account_name         TEXT,
  account_type         TEXT CHECK(account_type IN ('business', 'private')),
  invoice_id           INTEGER REFERENCES invoices(id),
  project_id           TEXT,
  description          TEXT,
  notes                TEXT,
  file_path            TEXT,
  ocr_raw              TEXT,
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at           TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice ON transactions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date_deleted ON transactions(date, deleted_at);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice_deleted ON transactions(invoice_id, deleted_at);

---------------------------------------------------------------------
-- ASSETS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS assets (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT NOT NULL,
  purchase_price       REAL NOT NULL,
  purchase_date        DATE NOT NULL,
  useful_life_years    INTEGER NOT NULL,
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  description          TEXT,
  status               TEXT DEFAULT 'active' CHECK(status IN ('active', 'sold', 'disposed')),
  sold_at              DATE,
  sale_price           REAL,
  transaction_id       INTEGER REFERENCES transactions(id),
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at           TIMESTAMP
);

---------------------------------------------------------------------
-- YEAR-END SNAPSHOTS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS year_end_snapshots (
  year                INTEGER PRIMARY KEY,
  bank_balance        REAL NOT NULL DEFAULT 0,
  receivables_end     REAL,
  supplier_payables   REAL NOT NULL DEFAULT 0,
  finalized_at        TIMESTAMP,
  notes               TEXT
);

CREATE INDEX IF NOT EXISTS idx_time_entries_date_deleted ON time_entries(date, deleted_at);
`

import Database from 'better-sqlite3'
import path from 'node:path'
import { mkdirSync } from 'node:fs'

let db: Database.Database | null = null

/**
 * Initialize the SQLite database at {accountingFolder}/.app/accounting.db
 * Sets WAL mode and foreign keys, then runs migrations.
 */
export function initDB(accountingFolder: string): void {
  const appDir = path.join(accountingFolder, '.app')
  mkdirSync(appDir, { recursive: true })

  const dbPath = path.join(appDir, 'accounting.db')
  db = new Database(dbPath)

  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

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

const CURRENT_VERSION = 1

function migrate(db: Database.Database): void {
  const version = db.pragma('user_version', { simple: true }) as number

  if (version < 1) {
    db.exec(SCHEMA_V1)
    db.pragma(`user_version = ${CURRENT_VERSION}`)
  }

  // Future: if (version < 2) { ... db.pragma('user_version = 2'); }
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
`

// ─── Depreciation Calculation ────────────────────────────────────

export interface DepreciationData {
  depreciableBase: number
  annualDepreciation: number
  thisYear: number
  bookValue: number
}

/**
 * Calculate depreciation for an asset in a given year using linear depreciation.
 * - depreciableBase: purchase_price × (business_use_percent / 100)
 * - annualDepreciation: depreciableBase / useful_life_years (rounded to 2 decimals)
 * - thisYear: depreciation for the specific year (0 after fully depreciated)
 * - bookValue: remaining book value after this year's depreciation
 *
 * @param purchase_price Original purchase price
 * @param purchase_date Purchase date (YYYY-MM-DD)
 * @param useful_life_years Useful life in years
 * @param business_use_percent Business use percentage (1-100)
 * @param year Calendar year for which to calculate depreciation
 */
export function calcDepreciation(
  purchase_price: number,
  purchase_date: string,
  useful_life_years: number,
  business_use_percent: number,
  year: number
): DepreciationData {
  const purchaseYear = Number.parseInt(purchase_date.slice(0, 4), 10)

  // Depreciable base: apply business_use_percent
  const depreciableBase = Math.round(purchase_price * (business_use_percent / 100) * 100) / 100

  // Annual depreciation (constant across all years)
  const annualDepreciation = Math.round((depreciableBase / useful_life_years) * 100) / 100

  // Years elapsed: acquisition year counts as year 1
  const yearsElapsed = year - purchaseYear + 1

  // If asset not yet purchased in this year
  if (yearsElapsed <= 0) {
    return {
      depreciableBase,
      annualDepreciation,
      thisYear: 0,
      bookValue: depreciableBase
    }
  }

  // Cumulative depreciation before this year
  const priorYears = yearsElapsed - 1
  const priorCumulative = Math.round(annualDepreciation * priorYears * 100) / 100

  // This year's depreciation (capped at remaining depreciableBase)
  const thisYearDepreciation = Math.max(
    0,
    Math.min(annualDepreciation, Math.round((depreciableBase - priorCumulative) * 100) / 100)
  )

  // Total cumulative depreciation (including this year)
  const totalCumulative = Math.round((priorCumulative + thisYearDepreciation) * 100) / 100

  // Book value after this year (never negative)
  const bookValue = Math.max(0, Math.round((depreciableBase - totalCumulative) * 100) / 100)

  return {
    depreciableBase,
    annualDepreciation,
    thisYear: thisYearDepreciation,
    bookValue
  }
}

import type Database from 'better-sqlite3'

export const LATEST_SCHEMA_VERSION = 8

/** Each step and its version marker execute atomically so an interrupted upgrade is retryable. */
export function migrateDatabase(db: Database.Database): void {
  let version = db.pragma('user_version', { simple: true }) as number
  if (version < 0 || version > LATEST_SCHEMA_VERSION) {
    throw new Error(`Unsupported database schema version: ${version}`)
  }

  const steps: Array<() => void> = [
    () => db.exec(SCHEMA_V1),
    () => addColumnIfMissing(db, 'assets', 'file_path TEXT'),
    () => db.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
      CREATE INDEX IF NOT EXISTS idx_transactions_deleted_at ON transactions(deleted_at);
      CREATE INDEX IF NOT EXISTS idx_assets_status_deleted ON assets(status, deleted_at);`),
    () => addColumnIfMissing(db, 'transactions', `payment_status TEXT
      CHECK(payment_status IN ('paid', 'to_pay', 'overdue'))`),
    () => db.exec(`UPDATE transactions SET account_name = 'Geschäftskonto'
      WHERE account_type = 'business' AND deleted_at IS NULL;
      UPDATE transactions SET account_name = 'Privatkonto'
      WHERE account_type = 'private' AND deleted_at IS NULL;`),
    () => addColumnIfMissing(db, 'invoices', 'description TEXT'),
    () => db.exec(`CREATE TABLE IF NOT EXISTS time_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT, date DATE NOT NULL, project_id TEXT,
      minutes INTEGER NOT NULL CHECK(minutes > 0), note TEXT,
      billed_invoice_id INTEGER REFERENCES invoices(id), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      deleted_at TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_time_entries_date ON time_entries(date);
    CREATE INDEX IF NOT EXISTS idx_time_entries_project ON time_entries(project_id);
    CREATE INDEX IF NOT EXISTS idx_time_entries_billed_invoice ON time_entries(billed_invoice_id);`),
    () => db.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_date_deleted ON transactions(date, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_transactions_invoice_deleted ON transactions(invoice_id, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_invoices_date_deleted ON invoices(date, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_invoices_status_deleted ON invoices(status, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_time_entries_date_deleted ON time_entries(date, deleted_at);`)
  ]

  while (version < LATEST_SCHEMA_VERSION) {
    const nextVersion = version + 1
    db.transaction(() => {
      steps[version]()
      db.pragma(`user_version = ${nextVersion}`)
    })()
    version = nextVersion
  }
}

function addColumnIfMissing(db: Database.Database, table: string, definition: string): void {
  const name = definition.trim().split(/\s+/)[0]
  const columns = db.pragma(`table_info(${table})`) as Array<{ name: string }>
  if (!columns.some((column) => column.name === name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`)
  }
}

// The original schema deliberately does not reference time_entries: that table arrived in v7.
const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT, phone TEXT,
  street TEXT, street_number TEXT, zip TEXT, city TEXT, country TEXT DEFAULT 'CH', notes TEXT,
  is_active INTEGER DEFAULT 1 CHECK(is_active IN (0, 1)), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP
);
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id), date DATE NOT NULL, due_date DATE,
  status TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'sent', 'paid', 'cancelled')),
  total REAL NOT NULL DEFAULT 0.0, currency TEXT DEFAULT 'CHF', notes TEXT, pdf_path TEXT,
  project_id TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, deleted_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  description TEXT NOT NULL, quantity REAL DEFAULT 1, unit TEXT, unit_price REAL NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, deleted_at TIMESTAMP
);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date DATE NOT NULL, amount REAL NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'capital_expenditure', 'private_einlage', 'private_entnahme')),
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  category_name TEXT, is_deductible INTEGER DEFAULT 1 CHECK(is_deductible IN (0, 1)), account_name TEXT,
  account_type TEXT CHECK(account_type IN ('business', 'private')), invoice_id INTEGER REFERENCES invoices(id),
  project_id TEXT, description TEXT, notes TEXT, file_path TEXT, ocr_raw TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, deleted_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice ON transactions(invoice_id);
CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, purchase_price REAL NOT NULL,
  purchase_date DATE NOT NULL, useful_life_years INTEGER NOT NULL,
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  description TEXT, status TEXT DEFAULT 'active' CHECK(status IN ('active', 'sold', 'disposed')),
  sold_at DATE, sale_price REAL, transaction_id INTEGER REFERENCES transactions(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, deleted_at TIMESTAMP
);
CREATE TABLE IF NOT EXISTS year_end_snapshots (
  year INTEGER PRIMARY KEY, bank_balance REAL NOT NULL DEFAULT 0, receivables_end REAL,
  supplier_payables REAL NOT NULL DEFAULT 0, finalized_at TIMESTAMP, notes TEXT
);`

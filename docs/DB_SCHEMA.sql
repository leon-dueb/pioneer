-- Pioneer Database Schema v9
-- SQLite via better-sqlite3
-- Run PRAGMA foreign_keys = ON before any operation.

PRAGMA foreign_keys = ON;
PRAGMA user_version = 9;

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
  number       TEXT NOT NULL UNIQUE,   -- Format: "INV-{YYYY}-{NNN}"
  customer_id  INTEGER NOT NULL REFERENCES customers(id),
  date         DATE NOT NULL,
  due_date     DATE,
  status       TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'sent', 'paid', 'cancelled')),
  total        REAL NOT NULL DEFAULT 0.0,  -- Denormalized. Recomputed from invoice_items.
  currency     TEXT DEFAULT 'CHF',
  notes        TEXT,
  pdf_path     TEXT,
  source       TEXT NOT NULL DEFAULT 'generated' CHECK(source IN ('generated', 'imported')),
  external_number TEXT,
  file_sha256  TEXT,
  content_revision INTEGER NOT NULL DEFAULT 1,
  pdf_revision INTEGER,
  pdf_pending_path TEXT,
  pdf_pending_revision INTEGER,
  project_id   TEXT,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMP
);

-- Status transitions:
--   draft → sent → paid
--   draft → cancelled
--   sent  → cancelled
--   paid is READ-ONLY (unlock via "Zahlung rückgängig")
--   overdue is NOT a DB status — computed live: status='sent' AND due_date < today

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
  unit         TEXT,  -- "h" | "Monat" | "Pauschal" | "Lizenz" | "Tag" | ""
  unit_price   REAL NOT NULL,
  -- No total field. Compute live: quantity * unit_price
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at   TIMESTAMP
);

---------------------------------------------------------------------
-- TRANSACTIONS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  date                 DATE NOT NULL,
  -- Effective payment/bookkeeping date for paid records. Legacy unpaid rows retain document date.
  document_date        DATE,
  due_date             DATE,
  amount               REAL NOT NULL,
  -- Always positive. Direction determined by type.
  -- For foreign currency: always the effective CHF amount per bank statement.
  type                 TEXT NOT NULL CHECK(type IN (
    'income',
    'expense',
    'capital_expenditure',
    'private_einlage',
    'private_entnahme'
  )),
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  -- Only relevant for type='expense'. Effective = amount * (bup/100).
  -- For all other types: always 100, not editable in UI.
  category_name        TEXT,
  -- Hardcopy from categoriesStore at save time.
  -- Does NOT change on later category rename → audit safety.
  -- Only set for 'income' and 'expense', otherwise NULL.
  is_deductible        INTEGER DEFAULT 1 CHECK(is_deductible IN (0, 1)),
  -- Hardcopy from categoriesStore. 0 = not deductible (taxes, AHV).
  account_name         TEXT,
  -- Hardcopy from settings.accounts (e.g. "PostFinance Business").
  account_type         TEXT CHECK(account_type IN ('business', 'private')),
  -- Private account on expense = implicit private deposit (Tab 4).
  invoice_id           INTEGER REFERENCES invoices(id),
  -- Nullable. Only set when transaction created via "Als bezahlt markieren".
  project_id           TEXT,
  -- ID from projects.json. Nullable. Name read live from projectsStore.
  description          TEXT,
  notes                TEXT,
  file_path            TEXT,
  -- Relative path, e.g. "2026/Receipts/REC-2026-001_Digitec.jpg". Nullable.
  ocr_raw              TEXT,
  -- Raw JSON response from Gemini. Nullable.
  payment_status       TEXT CHECK(payment_status IN ('paid', 'to_pay', 'overdue')),
  payment_date_inferred INTEGER NOT NULL DEFAULT 0 CHECK(payment_date_inferred IN (0, 1)),
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at           TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice ON transactions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date_deleted ON transactions(date, deleted_at);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice_deleted ON transactions(invoice_id, deleted_at);

---------------------------------------------------------------------
-- TIME ENTRIES
---------------------------------------------------------------------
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
CREATE INDEX IF NOT EXISTS idx_time_entries_date_deleted ON time_entries(date, deleted_at);

---------------------------------------------------------------------
-- ASSETS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS assets (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT NOT NULL,
  purchase_price       REAL NOT NULL,
  purchase_date        DATE NOT NULL,
  useful_life_years    INTEGER NOT NULL,
  -- Useful life in years. Determines linear depreciation rate.
  -- Rule of thumb: software/hardware 3-5y, office furniture 5-10y.
  business_use_percent INTEGER DEFAULT 100 CHECK(business_use_percent BETWEEN 1 AND 100),
  description          TEXT,
  status               TEXT DEFAULT 'active' CHECK(status IN ('active', 'sold', 'disposed')),
  sold_at              DATE,
  sale_price           REAL,
  transaction_id       INTEGER REFERENCES transactions(id),
  -- The sale's income transaction, set by assets:sell. NOT the purchase link (see below).
  purchase_transaction_id INTEGER REFERENCES transactions(id),
  -- Optional: linked capital_expenditure (purchase) transaction. Added in schema 10.
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at           TIMESTAMP
);

---------------------------------------------------------------------
-- YEAR-END SNAPSHOTS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS year_end_snapshots (
  year                INTEGER PRIMARY KEY,
  bank_balance        REAL NOT NULL DEFAULT 0,
  -- Business bank account balance per 31.12., entered manually.
  receivables_end     REAL,
  -- Open customer receivables per 31.12.
  -- Computed from sent invoices at finalization, user confirms or overrides.
  -- NULL = not yet finalized.
  supplier_payables   REAL NOT NULL DEFAULT 0,
  -- Open supplier invoices per 31.12. Default 0.
  finalized_at        TIMESTAMP,
  -- NULL = year still open (editable).
  -- Timestamp = snapshot frozen (read-only in UI).
  notes               TEXT
);

---------------------------------------------------------------------
-- DELETION BATCHES / FROZEN YEAR-END REPORTS
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS deletion_batches (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL,
  entity_id    TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  restored_at  TIMESTAMP
);

CREATE TABLE IF NOT EXISTS year_end_reports (
  year          INTEGER NOT NULL,
  revision      INTEGER NOT NULL,
  payload_json  TEXT NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  superseded_at TIMESTAMP,
  PRIMARY KEY (year, revision)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_year_end_reports_one_active
  ON year_end_reports(year) WHERE superseded_at IS NULL;

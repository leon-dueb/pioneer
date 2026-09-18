const Database = require('better-sqlite3')
const { mkdirSync, readFileSync } = require('node:fs')
const { dirname, join } = require('node:path')

const booksFolder = process.env.PIONEER_DEV_BOOKS_DIR

if (!booksFolder) {
  throw new Error('PIONEER_DEV_BOOKS_DIR must be set for the synthetic audit fixture')
}

const root = dirname(__dirname)
const databasePath = join(booksFolder, '.app', 'accounting.db')
mkdirSync(dirname(databasePath), { recursive: true })

const dbSource = readFileSync(join(root, 'src/main/migrations.ts'), 'utf8')
const schema = dbSource.match(/const SCHEMA_V1 = `([\s\S]*?)`\n$/m)?.[1]
if (!schema) throw new Error('Could not read the embedded Pioneer schema')

// Task 1 owns the real fresh-schema repair. This disposable fixture is
// deliberately stamped at the current pre-Task-1 schema so it can open the
// native shell without claiming a fresh database migrated successfully.
const v1WithoutPrematureIndex = schema.replace(
  'CREATE INDEX IF NOT EXISTS idx_time_entries_date_deleted ON time_entries(date, deleted_at);',
  ''
)
const migrationTail = `
ALTER TABLE assets ADD COLUMN file_path TEXT;
ALTER TABLE transactions ADD COLUMN payment_status TEXT CHECK(payment_status IN ('paid', 'to_pay', 'overdue'));
UPDATE transactions SET account_name = 'Geschäftskonto' WHERE account_type = 'business';
ALTER TABLE invoices ADD COLUMN description TEXT;
CREATE TABLE time_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date DATE NOT NULL,
  project_id TEXT,
  minutes INTEGER NOT NULL CHECK(minutes > 0),
  note TEXT,
  billed_invoice_id INTEGER REFERENCES invoices(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP
);
CREATE INDEX idx_time_entries_date ON time_entries(date);
CREATE INDEX idx_time_entries_project ON time_entries(project_id);
CREATE INDEX idx_time_entries_billed_invoice ON time_entries(billed_invoice_id);
CREATE INDEX idx_time_entries_date_deleted ON time_entries(date, deleted_at);
PRAGMA user_version = 8;
INSERT INTO customers (name, city) VALUES ('Synthetische Kundin GmbH', 'Frauenfeld');
INSERT INTO transactions (date, amount, type, account_name, account_type, description, payment_status)
  VALUES ('2026-09-18', 25.00, 'expense', 'Geschäftskonto', 'business', 'Synthetischer Testbeleg', 'paid');
`

const db = new Database(databasePath)
try {
  db.exec(`${v1WithoutPrematureIndex}\n${migrationTail}`)
} finally {
  db.close()
}

import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const profileRoot = mkdtempSync(join(tmpdir(), 'pioneer-dev-audit-'))
const booksFolder = join(profileRoot, 'books')
const userDataFolder = join(profileRoot, 'user-data')
const databasePath = join(booksFolder, '.app', 'accounting.db')

function createSchemaEightFixture() {
  mkdirSync(dirname(databasePath), { recursive: true })
  mkdirSync(userDataFolder, { recursive: true })

  const dbSource = readFileSync(join(root, 'src/main/db.ts'), 'utf8')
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
  const result = spawnSync('/usr/bin/sqlite3', [databasePath], {
    cwd: root,
    encoding: 'utf8',
    input: `${v1WithoutPrematureIndex}\n${migrationTail}`
  })
  if (result.status !== 0) {
    throw new Error(`Could not create synthetic SQLite fixture: ${result.stderr || result.stdout}`)
  }
}

createSchemaEightFixture()
console.log(`Synthetic books: ${booksFolder}`)
console.log(`Synthetic user data: ${userDataFolder}`)
console.log('The normal bootstrap store is intentionally unreachable in this profile.')

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const child = spawn(npm, ['run', 'dev'], {
  cwd: root,
  env: {
    ...process.env,
    PIONEER_DEV_PROFILE: '1',
    PIONEER_DEV_BOOKS_DIR: booksFolder,
    PIONEER_DEV_USER_DATA_DIR: userDataFolder
  },
  stdio: 'inherit'
})

child.on('exit', (code, signal) => {
  if (signal) console.error(`Synthetic Electron process ended with signal ${signal}`)
  if (code && code !== 0) console.error(`Synthetic Electron process exited ${code}`)
  rmSync(profileRoot, { recursive: true, force: true })
  process.exitCode = code ?? 1
})

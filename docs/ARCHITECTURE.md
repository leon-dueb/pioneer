# Architecture

## Electron Process Model

```
┌──────────────┐     IPC (invoke/handle)     ┌──────────────────┐
│   Renderer   │ ◄──────────────────────────► │   Main Process   │
│   (Vue.js)   │     via Preload bridge       │   (Node.js)      │
│              │                              │                  │
│  - Views     │                              │  - db.ts         │
│  - Components│                              │  - stores.ts     │
│  - Composables                              │  - ipc/*.ts      │
└──────────────┘                              └──────────────────┘
                                                     │
                                              ┌──────┴──────┐
                                              │             │
                                         accounting.db  settings.json
                                         (SQLite)       (electron-store)
```

## IPC Pattern

Every data operation follows this pattern:

**Main process (handler):**

```typescript
// src/main/ipc/transactions.ts
import { ipcMain } from 'electron'
import { getDB } from '../db'

export function registerTransactionHandlers() {
  ipcMain.handle('transactions:list', (_event, { year }) => {
    const db = getDB()
    return db
      .prepare(
        `
      SELECT * FROM transactions
      WHERE strftime('%Y', date) = ?
        AND deleted_at IS NULL
      ORDER BY date DESC
    `
      )
      .all(year.toString())
  })

  ipcMain.handle('transactions:create', (_event, data) => {
    const db = getDB()
    const stmt = db.prepare(`
      INSERT INTO transactions (date, amount, type, business_use_percent,
        category_name, is_deductible, account_name, account_type,
        description, notes, file_path, project_id)
      VALUES (@date, @amount, @type, @business_use_percent,
        @category_name, @is_deductible, @account_name, @account_type,
        @description, @notes, @file_path, @project_id)
    `)
    return stmt.run(data)
  })
}
```

**Preload (bridge):**

```typescript
// src/preload/index.ts
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  transactions: {
    list: (params: { year: number }) => ipcRenderer.invoke('transactions:list', params),
    create: (data: TransactionInput) => ipcRenderer.invoke('transactions:create', data)
    // ...
  }
  // invoices: { ... },
  // customers: { ... },
  // assets: { ... },
  // yearEnd: { ... },
})
```

**Renderer (Vue composable):**

```typescript
// src/renderer/src/composables/useTransactions.ts
export function useTransactions(year: Ref<number>) {
  const transactions = ref<Transaction[]>([])
  const loading = ref(false)

  async function load() {
    loading.value = true
    transactions.value = await window.api.transactions.list({ year: year.value })
    loading.value = false
  }

  return { transactions, loading, load }
}
```

## Database Initialization

> The illustrative snippet below predates the 2026 refinement's real migration system. The actual
> implementation lives in `src/main/migrations.ts` (`migrateDatabase`, currently schema version
> 10, each step and its `user_version` bump inside one transaction) and `src/main/db.ts`
> (`initDB`/`getDB`); WAL journals are preserved across restarts rather than deleted at startup,
> and a pre-migration backup is taken via SQLite's backup API before any upgrade.

```typescript
// src/main/db.ts
import Database from 'better-sqlite3'
import path from 'node:path'
import { readFileSync } from 'node:fs'

let db: Database.Database | null = null

export function initDB(accountingFolder: string): void {
  const dbPath = path.join(accountingFolder, '.app', 'accounting.db')
  db = new Database(dbPath)

  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  migrate(db)
}

export function getDB(): Database.Database {
  if (!db) throw new Error('Database not initialized')
  return db
}

const CURRENT_VERSION = 1

function migrate(db: Database.Database): void {
  const version = db.pragma('user_version', { simple: true }) as number

  if (version < 1) {
    const schema = readFileSync(path.join(__dirname, '../../docs/DB_SCHEMA.sql'), 'utf-8')
    db.exec(schema)
    db.pragma('user_version = 1')
  }

  // Future: if (version < 2) { ... db.pragma('user_version = 2'); }
}
```

## Config Bootstrap Flow

```
App Start
  │
  ▼
bootstrapStore (~/Library/Application Support/Pioneer/)
  │
  ├── accounting_folder = null?
  │     YES → Show onboarding dialog → User picks/creates folder
  │     NO  → Continue
  │
  ▼
initStores(accountingFolder)
  │  Creates/loads in {folder}/.app/:
  │  - settings.json (company, app, accounts)
  │  - categories.json (expense categories with is_deductible flag)
  │  - projects.json (project tags)
  │
  ▼
initDB(accountingFolder)
  │  Opens/creates {folder}/.app/accounting.db
  │  Runs PRAGMA foreign_keys = ON
  │  Runs migrations
  │
  ▼
createBackup()
  │  Copies accounting.db → .app/backups/{DATE}_accounting.db
  │  Applies retention: keep 30 daily + 12 monthly, delete rest
  │
  ▼
registerIPCHandlers()
  │  Registers all ipcMain.handle() calls
  │
  ▼
createWindow()
    Loads renderer (Vue app)
```

## Main-process services (`src/main/services/`)

The 2026 refinement (Tasks 3–7) extracted atomic domain operations out of the IPC handlers into
services, constructed with an explicit `{db, folder, ...}` dependency object rather than reaching
for the global `getDB()`/`getAccountingFolder()` singletons — this is what makes them testable in
isolation against a temporary SQLite file (see `tests/main/*.test.ts`). IPC handlers in
`src/main/ipc/*.ts` stay thin: construct the service, delegate, return.

| Service | Owns |
| --- | --- |
| `documents.ts` | Current-PDF lifecycle: staged generation, history preservation, atomic promotion, crash reconciliation |
| `invoices.ts` | Atomic invoice+line saves, `markPaid`/`undoPayment`, cancel/uncancel |
| `income-import.ts` | Imported-PDF income: hash-based duplicate detection, IMP numbering, byte-preserved originals |
| `expenses.ts` | `saveExpense`/`recordPayment`/`undoPayment` for expense and capital-expenditure transactions; an equipment purchase inserts its `capital_expenditure` transaction and linked `assets` row in one `db.transaction()` |
| `trash.ts` | Persistent Papierkorb: one `delete*`/matching `restore*` per domain (invoice, transaction, asset, customer, timeEntry, template), backed by `deletion_batches` |
| `reports.ts` | The one shared calculation path: `buildOverviewReport` (paid cash figures) and `computeYearEndFigures`/`buildYearEndReport`/`finalizeYearEndReport` (the Formular 14 profit chain, versioned against `year_end_reports`) |
| `period-guards.ts` | `isYearClosed`/`assertYearOpen` — the one rule ("an active, non-superseded `year_end_reports` row closes that year") every mutation service checks |

A payment/undo-payment command only ever guards the year the cash effect actually lands in — never
the document's own year — so a closed December bill or invoice can still receive a legitimate
January payment.

## File Naming Conventions

```
Invoices: INV-{YYYY}-{NNN}_{CustomerName}.pdf
Receipts: REC-{YYYY}-{NNN}_{Vendor}.{ext}
Exports:  Export_{YYYY-MM-DD}.xlsx
Backups:  {YYYY-MM-DD}_accounting.db
```

## Depreciation Calculation (live, never stored)

```typescript
function calcDepreciation(asset: Asset, year: number) {
  const purchaseYear = new Date(asset.purchase_date).getFullYear()
  const depreciableBase = asset.purchase_price * (asset.business_use_percent / 100)
  const annualDepreciation = Math.round((depreciableBase / asset.useful_life_years) * 100) / 100

  const yearsElapsed = year - purchaseYear + 1
  const priorTotal = Math.min(annualDepreciation * (yearsElapsed - 1), depreciableBase)
  const thisYear = Math.min(annualDepreciation, Math.max(0, depreciableBase - priorTotal))
  const bookValue = Math.max(
    0,
    depreciableBase - Math.min(annualDepreciation * yearsElapsed, depreciableBase)
  )

  return { depreciableBase, annualDepreciation, thisYear, bookValue, priorTotal }
}
```

## Type Definitions

```typescript
// src/shared/types.ts — imported by both main and renderer via preload

type TransactionType =
  | 'income'
  | 'expense'
  | 'capital_expenditure'
  | 'private_einlage'
  | 'private_entnahme'
type AccountType = 'business' | 'private'
type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled'
type AssetStatus = 'active' | 'sold' | 'disposed'

interface Transaction {
  id: number
  date: string // payment/bookkeeping date when paid; equals document_date while still open
  document_date: string | null // the receipt/bill date — never changed by recordPayment
  due_date: string | null
  amount: number
  type: TransactionType
  business_use_percent: number
  category_name: string | null
  is_deductible: number
  account_name: string | null
  account_type: AccountType | null
  invoice_id: number | null
  project_id: string | null
  description: string | null
  notes: string | null
  file_path: string | null
  payment_status: 'paid' | 'to_pay' | 'overdue' | null // NULL is a legacy pre-2026 row: means "paid, unknown date"
  payment_date_inferred: number
  created_at: string
  deleted_at: string | null
}

interface Customer {
  id: number
  name: string
  email: string | null
  phone: string | null
  street: string | null
  street_number: string | null
  zip: string | null
  city: string | null
  country: string
  notes: string | null
  is_active: number
  created_at: string
  deleted_at: string | null
}

interface Invoice {
  id: number
  number: string // INV-<year>-<seq> generated; IMP-<year>-<seq> imported (never consumes INV numbers)
  customer_id: number
  date: string
  due_date: string | null
  status: InvoiceStatus
  total: number
  currency: string
  notes: string | null
  pdf_path: string | null
  project_id: string | null
  source: 'generated' | 'imported'
  external_number: string | null // the original invoice number on an imported document
  file_sha256: string | null // dedupes repeated imports of the same PDF
  content_revision: number // bumped on every line/metadata change; documents.ts regenerates on bump
  pdf_revision: number | null
  created_at: string
  deleted_at: string | null
}

interface InvoiceItem {
  id: number
  invoice_id: number
  description: string
  quantity: number
  unit: string | null
  unit_price: number
  created_at: string
  deleted_at: string | null
}

interface Asset {
  id: number
  name: string
  purchase_price: number
  purchase_date: string
  useful_life_years: number
  business_use_percent: number
  description: string | null
  status: AssetStatus
  sold_at: string | null
  sale_price: number | null
  transaction_id: number | null // the SALE's income transaction (assets:sell) — NOT the purchase link
  purchase_transaction_id: number | null // the capital_expenditure transaction that created this asset, if any
  created_at: string
  deleted_at: string | null
}

interface YearEndSnapshot {
  year: number
  bank_balance: number
  receivables_end: number | null
  supplier_payables: number
  finalized_at: string | null
  notes: string | null
}
```

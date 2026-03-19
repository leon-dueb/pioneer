# Pioneer — Task List

Each task = one commit. Format: `T{XX}: {short description}`
Duration target: 30-60 min per task.
Status: `[ ]` pending, `[x]` done, `[~]` in progress.

---

## Phase 1: Project Skeleton (T01-T04)

### T01: Initialize electron-vite project

- [x] `npm create @electron-vite/create pioneer`
- [x] Select Vue + TypeScript template
- [x] Verify `npm run dev` starts empty Electron window
- [x] Add Tailwind CSS v4 (`@tailwindcss/vite`)
- [x] Add `@electron/rebuild` as devDependency
- [x] Configure postinstall script for better-sqlite3 rebuild
- [x] **Commit:** `T01: Initialize electron-vite project with Vue + Tailwind`

### T02: Folder structure + shared types

- [x] Create `src/main/ipc/` directory
- [x] Create `src/shared/types.ts` with all TypeScript interfaces (from `docs/ARCHITECTURE.md`)
- [x] Create `src/renderer/src/views/` and `src/renderer/src/composables/`
- [x] **Commit:** `T02: Set up folder structure and shared types`

### T03: SQLite setup + schema + migrations

- [x] `npm install better-sqlite3 @types/better-sqlite3`
- [x] Run `npx @electron/rebuild -m node_modules/better-sqlite3`
- [x] Implement `src/main/db.ts` (initDB, getDB, migrate)
- [x] Copy `docs/DB_SCHEMA.sql` into the app (or read at runtime)
- [x] Verify: app starts, creates `accounting.db`, all 6 tables exist
- [x] **Commit:** `T03: SQLite database with schema v1 and migration system`

### T04: electron-store + bootstrap flow

- [x] `npm install electron-store`
- [x] Implement `src/main/stores.ts` (bootstrapStore, settingsStore, categoriesStore, projectsStore)
- [x] Implement onboarding dialog (folder picker) when accounting_folder is null
- [x] Create default categories.json with common categories (Software, Hardware, Büromaterial, etc.) each with is_deductible flag
- [x] Verify: first start shows dialog, subsequent starts load directly
- [x] **Commit:** `T04: Config stores with bootstrap flow and onboarding`

---

## Phase 2: Preload + IPC Foundation (T05-T07)

### T05: Preload bridge + API types

- [ ] Implement `src/preload/index.ts` with contextBridge
- [ ] Define complete window.api interface (stubs for all domains)
- [ ] Add TypeScript declarations so renderer can use `window.api.*`
- [ ] **Commit:** `T05: Preload bridge with typed API surface`

### T06: App shell + sidebar navigation

- [ ] Install shadcn/vue (init)
- [ ] Create sidebar with all navigation items (Dashboard, E&A, Rechnungen, Assets, Kunden, Jahresabschluss, Einstellungen)
- [ ] Add year selector in sidebar
- [ ] Set up Vue Router with empty view components for each screen
- [ ] **Commit:** `T06: App shell with sidebar navigation and routing`

### T07: Settings screen

- [ ] Company info form (name, street, street_number, zip, city, email, phone)
- [ ] Accounts list (add, edit, delete, set default)
- [ ] Active year selector
- [ ] All changes saved to settingsStore
- [ ] **Commit:** `T07: Settings screen with company info and accounts`

---

## Phase 3: CRUD — Customers (T08-T09)

### T08: Customers backend (IPC handlers)

- [ ] Implement `src/main/ipc/customers.ts`: list, get, create, update, softDelete
- [ ] Register handlers in main process
- [ ] Wire up preload API
- [ ] **Commit:** `T08: Customer IPC handlers`

### T09: Customers UI

- [ ] Customer list view with search
- [ ] Create/edit dialog (all address fields needed for QR invoice)
- [ ] Soft-delete with confirmation
- [ ] **Commit:** `T09: Customer list and edit UI`

---

## Phase 4: CRUD — Transactions (T10-T13)

### T10: Categories + Projects management

- [ ] Categories screen (in Settings): add, rename, delete, toggle is_deductible
- [ ] Projects screen (in Settings): add, rename, archive
- [ ] Both stored in electron-store JSON
- [ ] **Commit:** `T10: Categories and projects management`

### T11: Transactions backend (IPC handlers)

- [ ] Implement `src/main/ipc/transactions.ts`: list (with year filter), create, update, softDelete
- [ ] Include computed field `amount_effective = ROUND(amount * bup / 100.0, 2)` in list query
- [ ] **Commit:** `T11: Transaction IPC handlers`

### T12: Transactions UI — list + filters

- [ ] E&A table view with columns: date, type (color-coded), category, account, amount, effective, description
- [ ] Filter bar: year, type, category, account, project, has-receipt toggle
- [ ] BUP < 100 shows both amounts with tooltip
- [ ] account_type='private' shows badge
- [ ] **Commit:** `T12: Transaction list view with filters`

### T13: Transactions UI — create/edit dialog

- [ ] Type selector (income, expense, capital_expenditure, private_einlage, private_entnahme)
- [ ] Dynamic fields based on type (BUP only for expense, category only for income/expense, etc.)
- [ ] Account selector (from settings.accounts)
- [ ] Date picker, amount input, description, notes
- [ ] File attachment (drag & drop or picker) → saves to {year}/Receipts/
- [ ] **Commit:** `T13: Transaction create/edit dialog`

---

## Phase 5: CRUD — Invoices (T14-T18)

### T14: Invoices backend (IPC handlers)

- [x] Implement `src/main/ipc/invoices.ts`: list, get, create, update, softDelete
- [x] Invoice number auto-generation: INV-{year}-{NNN}
- [x] Total recomputation from invoice_items on every item change
- [x] Status transition validation (enforce allowed transitions)
- [x] **Commit:** `T14: Invoice IPC handlers with status machine`

### T15: Invoice items backend

- [x] CRUD for invoice_items tied to invoice_id
- [x] After every item change: recompute and update invoices.total
- [x] **Commit:** `T15: Invoice items CRUD with total recomputation`

### T16: Invoices UI — list

- [x] Invoice list with status badges (draft=gray, sent=blue, overdue=red, paid=green, cancelled=strikethrough)
- [x] Overdue computed live: status='sent' AND due_date < today
- [x] Action buttons per status (see SPEC.md invoice workflow)
- [x] Delete button only active for draft/cancelled
- [x] **Commit:** `T16: Invoice list with status badges and actions`

### T17: Invoices UI — create/edit + items

- [x] Invoice form: customer selector, date, due_date, notes, project
- [x] Line items table: description, quantity, unit, unit_price, computed line total
- [x] Add/remove line items
- [x] Live total display
- [x] Read-only when status='paid'
- [x] **Commit:** `T17: Invoice create/edit form with line items`

### T18: Invoice payment workflow

- [x] "Als bezahlt markieren" dialog: date, amount (pre-filled from total), account selector
- [x] Validation: amount >= invoice.total
- [x] Creates income transaction with invoice_id
- [x] Sets status='paid', locks invoice
- [x] "Zahlung rückgängig": soft-deletes transaction, sets status='sent'
- [x] Cascade check on manual transaction delete
- [x] **Commit:** `T18: Invoice payment workflow with lock and cascade`

---

## Phase 6: CRUD — Assets (T19-T20)

### T19: Assets backend + depreciation logic

- [x] Implement `src/main/ipc/assets.ts`: list, get, create, update, softDelete, sell
- [x] Implement depreciation calculation function (from ARCHITECTURE.md)
- [x] List endpoint returns computed fields: depreciable_base, annual_depreciation, book_value for active_year
- [ ] **Commit:** `T19: Asset IPC handlers with live depreciation`

### T20: Assets UI

- [x] Asset list with status badges
- [x] Create/edit form: name, purchase_price, purchase_date, useful_life_years, BUP, description
- [x] Detail view: depreciation schedule table (all years from purchase to fully depreciated)
- [x] "Mark as sold" action: date + sale price
- [ ] **Commit:** `T20: Asset list and detail view with depreciation schedule`

---

## Phase 7: QR Invoice + OCR (T21-T23)

### T21: QR invoice PDF generation

- [x] `npm install swissqrbill pdfkit`
- [x] Implement PDF generation: company header + invoice content (PDFKit) + QR payment section (swissqrbill)
- [x] IBAN validation: reject QR-IBANs (IID 30000-31999)
- [x] Structured addresses (street, buildingNumber, zip as int, city, country)
- [x] Reference type NON (omit reference field)
- [x] Save to {year}/Invoices/INV-{year}-{NNN}\_{customer}.pdf
- [x] Store path in invoices.pdf_path
- [ ] **Commit:** `T21: QR invoice PDF generation with swissqrbill v4`

### T22: OCR integration (Gemini)

- [x] API key storage via safeStorage (macOS Keychain)
- [x] Settings UI: "Gemini API Key" field (masked, stored securely)
- [x] Gemini API call with base64 image → JSON extraction
- [x] Pre-fill transaction fields from OCR result
- [x] Foreign currency detection + warning
- [x] Store ocr_raw on transaction
- [ ] **Commit:** `T22: OCR receipt scanning via Gemini`

### T23: File management for receipts

- [x] Drag & drop zone in transaction dialog
- [x] File picker alternative
- [x] Copy file to {year}/Receipts/REC-{year}-{NNN}\_{vendor}.{ext}
- [x] Store relative file_path on transaction
- [x] Open file in Finder on click
- [ ] **Commit:** `T23: Receipt file attachment and management`

---

## Phase 8: Year-End / Jahresabschluss (T24-T31)

### T24: year_end_snapshots backend

- [x] Implement `src/main/ipc/year-end.ts`: get, upsert, finalize, unfinalize
- [x] computeReceivables: SUM(total) from sent invoices per 31.12.{year}
- [x] Finalize: set finalized_at = now, validate all fields present
- [x] Unfinalize: clear finalized_at (with confirmation in UI)
- [x] **Commit:** `T24: Year-end snapshot IPC handlers with finalization`

### T25: Jahresabschluss shell + Tab 1 (Einnahmen)

- [x] Jahresabschluss view with 7 tabs
- [x] Tab 1: Income total for selected year
- [x] Finalization status banner (finalized / open)
- [x] **Commit:** `T25: Year-end view shell with Tab 1 income`

### T26: Tab 2 — Ausgaben

- [x] Deductible expenses: brutto, privatanteil, effektiv
- [x] Non-deductible expenses (shown separately)
- [x] Breakdown by category
- [x] **Commit:** `T26: Tab 2 expenses with private share split`

### T27: Tab 3 — Abschreibungen

- [x] Depreciation table: all qualifying assets with purchase info, annual depreciation, cumulative, book value
- [x] Total depreciation for the year
- [x] Filter: active + sold assets where purchase_year <= year
- [x] **Commit:** `T27: Tab 3 depreciation schedule`

### T28: Tab 4 — Privatkonto

- [x] Explicit deposits (private_einlage)
- [x] Implicit deposits (expense/capex paid from private account)
- [x] Withdrawals (private_entnahme)
- [x] Net movement
- [x] **Commit:** `T28: Tab 4 private account statement`

### T29: Tab 5 — Vermögenslage

- [x] Bank balance (from snapshot, editable if not finalized)
- [x] Receivables (computed + override)
- [x] Supplier payables (manual input)
- [x] Asset book values (active only)
- [x] Total business net worth
- [x] Finalize / Unfinalize buttons
- [x] First-year alert if no prior snapshot exists
- [x] **Commit:** `T29: Tab 5 net worth statement with finalization`

### T30: Tab 6 — Formular 14

- [x] Full Formular 14 Sektion B mapping (see FORMULAR14.md)
- [x] Values in whole CHF (rounded)
- [x] Brutto expenses + Privatanteile deduction layout
- [x] Supplier payables beiblatt note (if applicable)
- [x] Read-only display (values computed from Tabs 1-5)
- [x] **Commit:** `T30: Tab 6 Formular 14 Sektion B display`

### T31: Tab 7 — AHV-Kalkulator

- [x] Input: Gewinn from Tab 6
- [x] Sliding scale calculation (5.371% - 10.00%)
- [x] FAK Thurgau 1.30%
- [x] Verwaltungskosten note
- [x] Disclaimer: "Provisorisch. Massgebend ist der Bescheid der Ausgleichskasse."
- [x] **Commit:** `T31: Tab 7 AHV calculator`

---

## Phase 9: Exports + Reports (T32-T33)

### T32: PDF export (Jahresabschluss Beilagen)

- [ ] Generate PDF via printToPDF() for each attachment:
  - Income/expense listing
  - Depreciation schedule
  - Private account statement
  - Net worth statement
  - Formular 14 summary (for reference, not the official form)
- [ ] Supplier payables beiblatt (conditional)
- [ ] Save to {year}/Jahresabschluss\_{year}.pdf
- [ ] **Commit:** `T32: PDF export for tax attachments`

### T33: Excel export (SheetJS)

- [ ] 5 sheets: Transaktionen, Rechnungen, Rechnungspositionen, Assets, Kunden
- [ ] Include computed fields (amount_effective, book_value)
- [ ] Save to {year}/Export\_{date}.xlsx
- [ ] **Commit:** `T33: Excel export with SheetJS`

---

## Phase 10: Polish (T34-T37)

### T34: Dashboard

- [ ] Income YTD, Expenses YTD (effective), Net Profit YTD
- [ ] Open invoices count + total
- [ ] Overdue invoices badge (red)
- [ ] Last 5 transactions list
- [ ] **Commit:** `T34: Dashboard with KPIs`

### T35: Filesystem sync check

- [ ] On startup (async, after UI load): verify all file_path and pdf_path entries exist on disk
- [ ] Check for orphaned files in Invoices/ and Receipts/ not linked in DB
- [ ] Show error modal with list of discrepancies
- [ ] No auto-repair — user decides
- [ ] **Commit:** `T35: Filesystem sync check on startup`

### T36: Backup retention

- [ ] After creating backup: scan .app/backups/
- [ ] Keep last 30 daily backups
- [ ] Keep 12 monthly backups (oldest per month)
- [ ] Delete everything else
- [ ] Run async after backup creation
- [ ] **Commit:** `T36: Backup retention policy`

### T37: Year changeover

- [ ] Detect active_year < current year on startup → show dialog
- [ ] Dialog: "Neues Jahr {year} starten?"
- [ ] Creates year folder ({year}/Invoices/, {year}/Receipts/)
- [ ] Updates active_year in settings
- [ ] Prompts to enter bank_balance for the previous year if no snapshot exists
- [ ] **Commit:** `T37: Year changeover dialog and folder creation`

---

## Dependency Graph

```
T01 → T02 → T03 → T04 → T05 → T06
                                 ↓
                    T07 (Settings)
                    T10 (Categories/Projects)
                                 ↓
              T08 → T09 (Customers)
              T11 → T12 → T13 (Transactions)
              T14 → T15 → T16 → T17 → T18 (Invoices) [requires T08]
              T19 → T20 (Assets)
                                 ↓
              T21 (QR PDF) [requires T14, T08]
              T22 → T23 (OCR) [requires T11]
                                 ↓
              T24 → T25 → T26 → T27 → T28 → T29 → T30 → T31 (Year-End)
                                 ↓
              T32 (PDF export) [requires T30]
              T33 (Excel export) [requires T11, T14, T19, T08]
                                 ↓
              T34 (Dashboard) [requires T11, T14]
              T35 (Filesystem check) [requires T11, T14]
              T36 (Backup retention) [requires T04]
              T37 (Year changeover) [requires T24]
```

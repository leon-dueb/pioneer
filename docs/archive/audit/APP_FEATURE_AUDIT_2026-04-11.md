# Pioneer App Audit - Feature and Product Analysis

Date: 2026-04-11
Scope: Implemented code paths and product behavior in this repository

## 1. What this app is

Pioneer is a local-first desktop accounting app for Swiss solo businesses (Einzelunternehmen), focused on practical bookkeeping and year-end tax preparation.

It is not a generic ERP. It is a focused accounting workflow tool that combines:
- Daily bookkeeping (income, expenses, invoices, assets)
- Swiss-specific invoice generation (QR invoice)
- OCR-assisted receipt capture
- Year-end tax preparation outputs

## 2. Purpose and idea

The app purpose is to reduce accounting friction for non-accountant founders/freelancers by offering a structured, guided workflow from daily transactions to year-end filing readiness.

Core product idea:
- Keep everything local and auditable
- Use simple and explicit bookkeeping rules
- Automate repetitive tasks (OCR, invoice numbering, depreciation, year-end summaries)
- Keep legal/tax outputs close to user actions during the year

## 3. USP (Unique Selling Proposition)

Evidence-backed USP from current implementation:

1. Swiss-first accounting workflow
- QR invoice generation with Swiss requirements and validation
- Year-end structure aligned to Swiss small-business style reporting
- Formular 14 relevant calculations in year-end outputs

2. Local-first by design
- Data is stored in a user-selected accounting folder
- SQLite + JSON settings stores under .app in that folder
- No cloud dependency required to operate core bookkeeping

3. AI OCR integrated into real bookkeeping flow
- Receipt OCR via Gemini API
- Extracted values are reviewed by user before posting
- OCR values can drive transaction creation/editing workflows

4. Tax-aware treatment of mixed use and private/business split
- business_use_percent is persisted and used in effective expense calculations
- private vs business account typing affects downstream reporting

5. Year-end finalization model
- Snapshot-based year-end values
- Finalize/unfinalize controls to lock/unlock year-end state

## 4. How it works (high-level)

## 4.1 Architecture

- Desktop shell: Electron
- UI: Vue 3 + Vue Router
- Main process: IPC handlers for all business operations
- Persistence:
  - SQLite database for accounting entities
  - electron-store JSON for settings/categories/projects/bootstrap
- Security-sensitive secret:
  - Gemini API key via secure secrets flow (not plain settings JSON)

Main process registers dedicated handler modules for:
- settings
- customers
- transactions
- invoices
- invoice items
- assets
- OCR
- year end
- exports
- time tracking
- invoice templates

## 4.2 Data flow

1. Renderer triggers operation through preload bridge
2. IPC handler validates input and executes business logic
3. SQLite and/or store updated
4. Renderer refreshes lists and summaries

## 4.3 Startup and reliability behavior

- App loads/validates accounting folder
- Initializes stores and DB
- Runs backup creation with retention policy
- Registers IPC handlers
- Runs file system sync checks for missing/orphaned files
- Supports bootstrap error handling and folder reset flow

## 5. UI structure and user journey

Primary app navigation includes:
- Dashboard
- Transactions (all bookings)
- Time tracking
- Expenses
- Invoices
- Assets
- Customers
- Organisation
- Templates
- Year-end
- Settings

Notable UI behavior:
- Sidebar year switcher
- PDF drop zone in sidebar to start new expense flow
- Full editor pages for expenses, invoices, and time entries
- Status-driven invoice actions (draft/sent/paid/cancelled)
- Year-end tabbed reporting workflow

## 6. Detailed implemented features

## 6.1 Onboarding and bootstrap

- Accounting folder selection and persistence
- Recovery paths when folder is missing/unreadable
- AppGate bootstrap states (loading, needs-folder, initializing, ready, error)
- Folder reset/reselection flow

## 6.2 Settings and master data

- Company profile management
- Account setup with business/private typing
- Active year management
- Category CRUD-like management through settings store
- Project management through settings store
- Gemini API key set/test/delete/status
- App health endpoint

## 6.3 Transactions and expenses

- Transaction list by year
- Create/update/soft-delete transactions
- Supported transaction types:
  - income
  - expense
  - capital_expenditure
  - private_einlage
  - private_entnahme
- Effective amount calculation based on business_use_percent
- Receipt file handling:
  - next receipt number
  - save receipt from path/buffer
  - open receipt
  - receipt preview
- Invoice linkage consistency behavior when related transactions change

## 6.4 OCR ingestion

- OCR scan from receipt file path
- OCR scan from in-memory buffer (base64 + mime)
- Category options passed into OCR prompt path
- Boundary checks for allowed file paths
- Explicit failure when Gemini key is missing

## 6.5 Invoicing

- Invoice CRUD-like lifecycle:
  - list/get/create/update
  - mark sent
  - mark paid
  - undo payment
  - cancel
  - soft delete (status constrained)
- Invoice numbering support
- Invoice PDF generation
- PDF open and preview
- Status transition rules enforced in code
- Paid invoice protection (read-only behavior)

## 6.6 Invoice items

- List/get/create/update/soft-delete invoice items
- Item-level data supports quantity, unit, unit_price
- Invoice totals recalculated through invoice utility flow

## 6.7 Customers

- List/get/create/update/soft-delete customers
- Address fields suitable for invoice output usage
- Invoice count lookup endpoint

## 6.8 Assets and depreciation

- List/get/create/update/soft-delete assets
- Sell asset flow with date/price and transaction linkage behavior
- Dispose asset flow
- Open associated asset file
- Linear depreciation calculation utility used across reporting contexts

## 6.9 Time tracking

- List/create/get/update/soft-delete time entries
- Build invoice draft from selected time entries
- Mark time entries as billed for invoice linkage

## 6.10 Invoice templates

- List/get/create/update/delete templates
- Apply template to invoice drafting flow
- Template storage in app templates folder

## 6.11 Year-end workflow

- Get year-end snapshot
- Upsert snapshot values
- Finalize year
- Unfinalize year
- Receivables computation and snapshot interplay
- Finalized year write-protection checks in handler logic

## 6.12 Exports and reporting

- Year-end PDF export
- Excel export
- Time tracking CSV export
- Hidden-window HTML-to-PDF generation flow for report output

## 7. Functional model summary (what user can accomplish)

A user can run a complete cycle:
- Set up company/accounting context
- Capture expenses manually or via OCR
- Create and manage invoices and payments
- Track billable time and convert to invoice drafts
- Track assets and depreciation
- Manage customers/projects/categories
- Prepare and finalize year-end financial snapshot
- Export year-end and structured data outputs

This means Pioneer supports both day-to-day operations and year-end closure in one tool.

## 8. Constraints and assumptions in current implementation

- Revenue recognition follows implemented transaction/invoice logic rather than full accrual accounting model
- App is strongly local-file-system dependent (folder and path integrity are central)
- OCR depends on external Gemini API availability and valid key
- Year context (active_year) drives many screens and outputs
- Soft delete semantics are pervasive; historical records remain in DB

## 9. Audit conclusion

Pioneer is a focused Swiss bookkeeping desktop product with strong local-first architecture and practical automation around receipt capture, invoicing, and year-end preparation.

Its strongest product differentiators are:
- Local trust model + durability behavior
- Swiss invoicing and year-end orientation
- Embedded OCR workflow that feeds actual bookkeeping entities

It already contains a broad and coherent feature surface for solo-business accounting, rather than just a prototype around one module.

## 10. Evidence map (key files)

Product and architecture docs:
- README.md
- docs/SPEC.md
- docs/ARCHITECTURE.md

Core runtime and bootstrap:
- src/main/index.ts
- src/main/stores.ts
- src/main/lib/startup-maintenance.ts

Business entities and shared contracts:
- src/shared/types.ts

Main IPC feature surface:
- src/main/ipc/settings.ts
- src/main/ipc/customers.ts
- src/main/ipc/transactions.ts
- src/main/ipc/invoices.ts
- src/main/ipc/invoice-items.ts
- src/main/ipc/assets.ts
- src/main/ipc/time-tracking.ts
- src/main/ipc/invoice-templates.ts
- src/main/ipc/ocr.ts
- src/main/ipc/year-end.ts
- src/main/ipc/exports.ts

Renderer navigation and flows:
- src/renderer/src/router.ts
- src/renderer/src/components/Sidebar.vue
- src/renderer/src/components/AppGate.vue
- src/renderer/src/composables/useAppBootstrap.ts

## 11. Questions for you (to refine this into a product-facing one-pager)

1. Should the final document be strictly German (client-facing), or bilingual (DE/EN) for team use?
2. Do you want planned features separated from implemented features in a second section?
3. Should I produce a second version focused on marketing positioning (value proposition + messaging) instead of technical audit language?
4. Should I add screenshots/wireflow references from current UI pages for a visual feature catalog?

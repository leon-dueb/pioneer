# Pioneer — Specification

The behavioural specification for Pioneer: data model, business rules, and the
Swiss tax logic the app implements.

---

## Core Decisions

- **Ist-Methode** (cash-basis): transactions recorded only when money moves.
- **Single DB file** (`accounting.db`), year-spanning. No separate file per year.
- **Soft delete** on all tables. Never hard-delete anything.
- **Two PDF engines**: swissqrbill+PDFKit for invoices, printToPDF() for reports. Never mix.
- **Linear depreciation** only. Full year in purchase year, half a year in the sale year; the remaining book value is written off in the sale year.
- **Year-end snapshots** freeze financial data at finalization. No live cross-year queries.

---

## Settings (electron-store, JSON files in .app/)

`settings.json`: company info, app prefs (language, active_year, auto_backup), bank accounts array.
`categories.json`: expense categories with `is_deductible` flag.
`projects.json`: project tags (id + name).

Accounts have `type: "business" | "private"` and one `is_default: true`.

---

## Transaction Types

| type                | Formular 14                           | Private Account                             |
| ------------------- | ------------------------------------- | ------------------------------------------- |
| income              | Einnahmen: SUM(amount)                | —                                           |
| expense             | If deductible: SUM(amount \* bup/100) | If account_type='private': implicit Einlage |
| capital_expenditure | — (only via depreciation)             | If account_type='private': implicit Einlage |
| private_einlage     | —                                     | Einlage: SUM(amount)                        |
| private_entnahme    | —                                     | Entnahme: SUM(amount)                       |

---

## Invoice Workflow

```
draft → sent → paid → (read-only)
  ↓       ↓
cancelled cancelled
```

- draft: fully editable, no transaction created
- sent: no transaction, but counts as receivable per 31.12.
- paid: triggers income transaction, invoice locked
- cancelled: from draft or sent only
- overdue: computed live (sent + due_date < today), not a DB status
- Delete (soft, via Papierkorb — `src/main/services/trash.ts::deleteInvoice`): any status except
  `paid` (require an explicit payment reversal first); moves to trash with its own active line
  items and any billed time-entry links, restorable exactly as removed (a line already deleted
  before this batch stays deleted; a time entry re-billed elsewhere while trashed is never stolen
  back on restore)

**"Als bezahlt markieren":** Creates income transaction with invoice_id. Sets status='paid'.
**"Zahlung rückgängig":** Soft-deletes the transaction. Sets status='sent'.
**Cascade on manual transaction delete:** If remaining transaction SUM < invoice.total → status='sent'
(and the reverse: restoring that transaction from trash flips a `sent` invoice back to `paid` once
its recorded payments cover the total again — see `trash.ts::restoreTransaction`).

---

## Asset Depreciation

```
depreciable_base = purchase_price * (business_use_percent / 100)
annual = ROUND(depreciable_base / useful_life_years, 2)
```

- Purchase year: full annual depreciation (no proration)
- Sale year: **half-year** depreciation (`min(annualDepreciation / 2, remainingBase)`, see
  `src/main/lib/depreciation.ts::calculateDepreciation`) — Halbjahresregel, standard Swiss
  practice for a disposal mid-year. This line previously said "full annual depreciation," which
  contradicted the already-shipped, tested code; corrected during the 2026 refinement's Task 12
  pass to document actual behaviour rather than leave the two disagreeing indefinitely. Every
  relevant primary source (ahv-iv.ch, estv.admin.ch, steuerverwaltung.tg.ch, steuerpraxis.tg.ch)
  was unreachable from this environment (network egress policy) across multiple sessions, so this
  was a documentation correction to match the existing, working, less-disruptive behaviour — not
  a primary-source-verified ruling. If a future session gets primary-source access and finds
  full-year is actually correct for a Thurgau sole proprietorship, both this line and the code
  need to change together.
- Sale year: the book value left after that half year is written off as "Restbuchwert verkaufter
  Anlagen" (part of Geschäftsausgaben brutto), so the year's profit carries proceeds minus book
  value rather than the gross proceeds. Only the business share of the proceeds
  (`sale_price × business_use_percent`) is booked as income.
- Post-sale: zero
- Items < CHF 1'000: may be booked as direct expense instead of asset

---

## QR Invoice (swissqrbill v4)

- Reference type: NON (no reference field in data object)
- Regular IBAN only (not QR-IBAN; IID 30000-31999 blocked)
- Structured addresses required (SPS v2.3, since 22.11.2025)
- zip must be integer, not string

---

## OCR (Gemini 2.5 Flash)

Prompt extracts: { date, amount, vendor, currency }. User always confirms.
Foreign currency: warning + manual CHF override.
API key stored in macOS Keychain via safeStorage, never in JSON.

---

## Year-End Process

1. User enters bank_balance in year_end_snapshots
2. App computes receivables_end from sent invoices per 31.12.
3. User confirms or overrides receivables_end
4. User sets supplier_payables (default 0)
5. "Finalisieren" sets finalized_at timestamp → read-only
6. "Finalisierung aufheben" clears timestamp (with confirmation dialog)

First-year alert: if no prior-year snapshot exists, user must create one explicitly.

---

## Startup Sequence

1. Load bootstrapStore → get accounting_folder (or show onboarding)
2. Init all electron-stores in .app/
3. Open DB, run PRAGMA foreign_keys = ON, run migrations
4. Create backup, apply retention (30 daily + 12 monthly)
5. Register all IPC handlers
6. Create window, load Vue app
7. Background: filesystem sync check (verify file_path / pdf_path exist)
8. Year-change check: if active_year < current year → show dialog

---

## Screens

- **Dashboard:** Income YTD, expenses YTD (effective), net profit, open invoices, overdue badge, last 5 transactions
- **Einnahmen & Ausgaben:** Table with filters (year, type, category, account, project, has-receipt). BUP < 100 shows tooltip. Private account shows badge.
- **Rechnungen:** Status badges. Actions: generate PDF, mark sent, mark paid, undo payment, cancel. Delete only for draft/cancelled.
- **Assets:** Table with status badges. Detail view: depreciation schedule for all years.
- **Jahresabschluss:** Tabs 1-7 (Income, Expenses, Depreciation, Private, Net Worth, AHV, Formular 14).
- **Kunden:** CRUD with address fields for QR invoice.
- **Einstellungen:** Company info, accounts, categories, projects, active year.

---

## Legal Reference

| Rule                                                                          | Source                                              |
| ----------------------------------------------------------------------------- | --------------------------------------------------- |
| Simplified bookkeeping required                                               | Art. 957 Abs. 2 OR                                  |
| Cash-basis (Ist-Methode)                                                      | Standard for simplified bookkeeping                 |
| 10-year retention                                                             | OR                                                  |
| Linear depreciation accepted                                                  | Steuerpraxis TG, ESTV guidelines                    |
| < CHF 1'000 immediate write-off                                               | Common practice, accepted by TG                     |
| Income taxes not deductible in F14                                            | Formular 14, Ziffer 4                               |
| Personal AHV/IV/EO contributions are business expenses (category `AHV/IV/EO`) | TG Wegleitung 2026, Ziffer 2 and 15.1               |
| AHV estimate: profit + booked AHV, sinking-scale brackets                     | AHV Merkblatt 2.02 (Stand 1.1.2026), Ziffer 6 and 9 |
| QR invoice SPS v2.3                                                           | SIX, since 22.11.2025                               |
| No VAT (< CHF 100k revenue)                                                   | MWSTG Art. 10                                       |

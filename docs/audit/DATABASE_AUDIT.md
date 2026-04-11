# Pioneer v1 — Database Audit

**Date:** 2026-03-19
**Scope:** Schema vs docs, constraints, migrations, query patterns

---

## Summary

The database schema is **well-designed and matches the spec exactly**. CHECK constraints are properly implemented for enums and ranges. The main gaps are **missing positive-value constraints** on monetary fields and **non-indexable year filtering** queries.

---

## 1. Schema vs Documentation Alignment

### Status: IN SYNC

The embedded schema in `src/main/db.ts:59-177` (SCHEMA_V1) matches `docs/DB_SCHEMA.sql` exactly.

**Verified elements:**
- All 6 tables present: `customers`, `invoices`, `invoice_items`, `transactions`, `assets`, `year_end_snapshots`
- Foreign keys: `invoices.customer_id → customers(id)`, `invoice_items.invoice_id → invoices(id)`, `transactions.invoice_id → invoices(id)`, `assets.transaction_id → transactions(id)`
- CHECK constraints on enums:
  - `customers.is_active IN (0, 1)` ✓
  - `invoices.status IN ('draft', 'sent', 'paid', 'cancelled')` ✓
  - `transactions.type IN ('income', 'expense', 'capital_expenditure', 'private_einlage', 'private_entnahme')` ✓
  - `transactions.business_use_percent BETWEEN 1 AND 100` ✓
  - `transactions.is_deductible IN (0, 1)` ✓
  - `transactions.account_type IN ('business', 'private')` ✓
  - `assets.business_use_percent BETWEEN 1 AND 100` ✓
  - `assets.status IN ('active', 'sold', 'disposed')` ✓
- Indexes: `idx_invoices_status`, `idx_invoices_customer`, `idx_transactions_date`, `idx_transactions_invoice` ✓
- `PRAGMA foreign_keys = ON` in `initDB()` ✓
- `PRAGMA journal_mode = WAL` in `initDB()` ✓

---

## 2. Missing Constraints

These should be added in **migration v2**:

### 2.1 `CHECK(amount > 0)` on `transactions`

The spec says amounts are "always positive." Currently `amount REAL NOT NULL` allows negative and zero values. Application-level validation in `assets:create` checks positive, but `transactions:create` does not.

```sql
-- Migration v2
ALTER TABLE transactions ADD CHECK(amount > 0);
```

Note: SQLite does not support `ALTER TABLE ... ADD CHECK`. Migration must recreate the table or add a trigger. Recommended approach: **add application-level validation** (simpler, no schema change needed) + note for future schema versions.

### 2.2 `CHECK(purchase_price > 0)` on `assets`

Application code validates this in `assets:create` (line 110), but the DB constraint is missing.

### 2.3 `CHECK(quantity > 0)` on `invoice_items`

Currently `quantity REAL DEFAULT 1` — allows zero or negative quantities. No application-level validation exists.

### 2.4 `CHECK(unit_price > 0)` on `invoice_items`

Currently `unit_price REAL NOT NULL` — allows zero or negative. No application-level validation exists.

### 2.5 `CHECK(total >= 0)` on `invoices`

Currently `total REAL NOT NULL DEFAULT 0.0` — allows negative totals (if items have negative prices).

### Recommended Approach

Since SQLite doesn't support `ALTER TABLE ADD CONSTRAINT`, the cleanest approach for v2 migration is:

1. **Add application-level validation** to all IPC create/update handlers (immediate fix)
2. **Document** the missing DB constraints for awareness
3. **If a full schema recreation is ever needed** (e.g., for a larger migration), add the CHECK constraints then

This is pragmatic — the application validation catches the same errors, and the data is local (no multi-client race conditions).

---

## 3. Query Patterns

### 3.1 Year Filtering Uses `strftime()` — Non-Indexable

**Affected queries:**
- `transactions:list` (`transactions.ts:40`): `WHERE strftime('%Y', date) = ?`
- `invoices:list` (`invoices.ts:111`): `WHERE strftime('%Y', date) = ?`
- `exports.ts:140`: `WHERE strftime('%Y', t.date) = ?`
- `exports.ts:158`: `WHERE strftime('%Y', i.date) = ?`
- `exports.ts:176`: `WHERE strftime('%Y', i.date) = ?`

The `strftime()` function call prevents SQLite from using `idx_transactions_date`.

**Better pattern:**
```sql
WHERE date >= '2026-01-01' AND date < '2027-01-01'
```

**Impact:** Negligible for current dataset sizes (sole proprietorship, hundreds of rows). Worth fixing during backend refactoring for correctness, but not urgent.

### 3.2 Soft Delete Filter Consistently Applied

All SELECT queries include `WHERE deleted_at IS NULL` — verified across all IPC handlers. No gaps found.

### 3.3 ROUND Used in Monetary Calculations

- `ROUND(COALESCE(SUM(quantity * unit_price), 0), 2)` in invoice total calculation ✓
- `ROUND(t.amount * t.business_use_percent / 100.0, 2)` for effective amount ✓

Correct pattern — matches spec requirement for Rappen precision.

### 3.4 Transaction Wrapping

Multi-step operations correctly use `db.transaction()`:
- `invoices:create` (retry loop for unique number) ✓
- `invoices:markPaid` (create transaction + update status) ✓
- `invoices:undoPayment` (soft-delete transactions + update status) ✓
- `transactions:softDelete` (soft-delete + cascade to invoice) ✓
- `invoiceItems:create/update/softDelete` (operation + recalculate total) ✓
- `assets:sell` (create transaction + update asset) ✓

No missing transaction boundaries found.

---

## 4. Migration System

### Current State

- `PRAGMA user_version` tracks schema version
- `CURRENT_VERSION = 1`
- Single `SCHEMA_V1` string creates all tables
- Future migration placeholder: `// Future: if (version < 2) { ... }`

### Assessment

The migration system is sound but minimal. For v2, the pattern is clear:

```typescript
if (version < 2) {
  // Add new constraints, indexes, or columns
  db.exec(`...`)
  db.pragma('user_version = 2')
}
```

### Recommendation

No changes needed to the migration infrastructure. When v2 is needed (e.g., for adding constraints via triggers or new columns), the existing pattern works.

---

## 5. Data Integrity Observations

### 5.1 `zip` Column Type Mismatch

`customers.zip` is `TEXT`, but the QR invoice code (`qr-invoice.ts`) needs it as an integer for the structured address format. This is handled in application code with a `tryZipInt` helper.

**Risk:** Low. Swiss ZIP codes are always numeric (4 digits), so TEXT→INT conversion is safe. But if a user enters "CH-8000" the QR invoice would silently fall back.

**Recommendation:** Validate ZIP format on customer save (4-digit numeric only for CH country).

### 5.2 `project_id` is TEXT, Not a FK

`transactions.project_id` and `invoices.project_id` are TEXT columns referencing project IDs stored in `projects.json` (electron-store). There's no foreign key or referential integrity.

**Assessment:** Acceptable. Projects are stored in JSON, not the database. If a project is deleted, its ID remains on old transactions as a historical label. This is by design (per spec).

### 5.3 Category/Account as Hardcopy Values

`transactions.category_name` and `transactions.account_name` store the value at creation time, not a FK. This means renaming a category in settings won't update existing transactions.

**Assessment:** Correct per spec — this is the intended "hardcopy" behavior. Historical transactions retain their original category/account labels.

### 5.4 Year-End Snapshot as Primary Key

`year_end_snapshots` uses `year INTEGER PRIMARY KEY` — one row per fiscal year. The `INSERT ... ON CONFLICT(year) DO UPDATE` pattern in the handlers is correct for upsert behavior.

---

## 6. Dual Folder Naming

### Problem

`src/main/stores.ts` creates both naming conventions on initialization:
- `{year}/REC/` and `{year}/Receipts/`
- `{year}/INV/` and `{year}/Invoices/`

But the actual save handlers only use `REC` and `INV`. The `Receipts`/`Invoices` folders are created but never written to.

The filesystem sync check (`startup-maintenance.ts`) scans both naming patterns when looking for orphaned files.

### Fix

Choose one convention and remove the other:
- **Recommended:** Keep `REC`/`INV` (shorter, already in use)
- Remove `Receipts`/`Invoices` folder creation from `stores.ts`
- Remove alternate folder scanning from `startup-maintenance.ts`
- Or: keep both in sync check for backwards compatibility with any manually-placed files

---

## 7. Action Items for Implementation Chat

1. **Add application-level validation** for positive amounts on `transactions:create`, `invoiceItems:create`, `invoiceItems:update`
2. **Add ZIP format validation** on customer create/update (4-digit numeric for CH)
3. **Replace `strftime()` year filters** with range queries
4. **Clean up dual folder naming**
5. **Document migration v2 template** for future use

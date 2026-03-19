# Pioneer v1 — Security Audit

**Date:** 2026-03-19
**Scope:** Electron security, IPC handlers, input validation, file handling, SQL safety

---

## Summary

Pioneer v1 has strong security foundations (parameterized queries, context isolation, safeStorage for secrets), but has **3 critical gaps** in IPC handlers that must be fixed before production use.

| Severity | Count | Area |
|----------|-------|------|
| Critical | 4 | Dynamic SQL column names in UPDATE handlers |
| High | 5 | Path traversal in file operations |
| Medium | 3 | Missing input validation |
| Low | 2 | Electron config hardening |

---

## Critical — Dynamic SQL Column Injection

### Problem

Four IPC update handlers build SQL column names from `Object.keys(data)` with only an exclusion set (blocking `id`, `created_at`, `deleted_at`). Since the renderer sends arbitrary objects via IPC, a compromised renderer could inject column names like `"status = 'paid' --"` into the SET clause.

While this is a local desktop app (attacker must already have access to the machine), this violates defense-in-depth and could cause data corruption bugs even without malicious intent.

### Affected Handlers

**1. `transactions:update`** (`src/main/ipc/transactions.ts:90-109`)
```typescript
// CURRENT (unsafe) — exclusion set
const excluded = new Set(['id', 'created_at', 'deleted_at', 'amount_effective'])
const keys = Object.keys(data).filter((k) => !excluded.has(k))
const setClause = keys.map((k) => `${k} = @${k}`).join(', ')
```

**2. `customers:update`** (`src/main/ipc/customers.ts:37-56`)
```typescript
// CURRENT (unsafe) — no allowlist at all
for (const [key, value] of Object.entries(data)) {
  if (key === 'id' || key === 'created_at' || key === 'deleted_at') continue
  fields.push(`${key} = @${key}`)
}
```

**3. `invoices:update`** (`src/main/ipc/invoices.ts:179-209`)
```typescript
// CURRENT (unsafe) — exclusion set
const excluded = new Set(['id', 'created_at', 'deleted_at'])
const keys = Object.keys(data).filter((key) => !excluded.has(key))
```

**4. `invoiceItems:update`** (`src/main/ipc/invoice-items.ts:88-112`)
```typescript
// Same exclusion-set pattern
const excluded = new Set(['id', 'created_at', 'deleted_at'])
```

### Fix — Follow `assets:update` Pattern

`assets:update` (`src/main/ipc/assets.ts:184-195`) already does this correctly:

```typescript
// CORRECT — explicit allowlist
const mutableFields = [
  'name', 'purchase_price', 'purchase_date',
  'useful_life_years', 'business_use_percent',
  'description', 'status', 'sold_at', 'sale_price', 'transaction_id'
] as const

const fieldsToUpdate = mutableFields.filter((field) => data[field] !== undefined)
```

**Action:** Apply this `mutableFields` allowlist pattern to all 4 affected handlers:

- **transactions:** `['date', 'amount', 'type', 'business_use_percent', 'category_name', 'is_deductible', 'account_name', 'account_type', 'invoice_id', 'project_id', 'description', 'notes', 'file_path', 'ocr_raw']`
- **customers:** `['name', 'email', 'phone', 'street', 'street_number', 'zip', 'city', 'country', 'notes', 'is_active']`
- **invoices:** `['number', 'customer_id', 'date', 'due_date', 'status', 'total', 'currency', 'notes', 'pdf_path', 'project_id']`
- **invoice_items:** `['invoice_id', 'description', 'quantity', 'unit', 'unit_price']`

---

## High — Path Traversal in File Operations

### Problem

Five IPC handlers accept file paths or path segments from the renderer and use them in `path.join()` without verifying the resolved path stays within the accounting folder. A compromised renderer could send `../../etc/passwd` as a filename.

### Affected Handlers

**1. `transactions:saveReceipt`** (`src/main/ipc/transactions.ts:166-181`)
```typescript
// formatStr comes from renderer, used directly
const newPath = path.join(receiptsDir, formatStr)
copyFileSync(originalPath, newPath)
```

**2. `transactions:saveReceiptBuffer`** (`src/main/ipc/transactions.ts:183-198`)
```typescript
// Same issue with formatStr
const newPath = path.join(receiptsDir, formatStr)
writeFileSync(newPath, data)
```

**3. `transactions:openReceipt`** (`src/main/ipc/transactions.ts:200-210`)
```typescript
// relativePath not validated
const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
shell.showItemInFolder(absolutePath)
```

**4. `invoices:openPdf`** (`src/main/ipc/invoices.ts:237-249`)
```typescript
// Same pattern
const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
```

**5. `ocr:scanReceipt`** — accepts arbitrary file path, reads file content and sends to Gemini API.

### Fix — Add Path Containment Check

Create a shared utility function:

```typescript
// src/main/lib/path-safety.ts
import path from 'node:path'

export function assertPathWithin(basePath: string, targetPath: string): string {
  const resolved = path.resolve(basePath, targetPath)
  if (!resolved.startsWith(basePath + path.sep) && resolved !== basePath) {
    throw new Error('Path traversal detected: path escapes base directory')
  }
  return resolved
}
```

Apply to all 5 handlers:
- `saveReceipt`: Validate `formatStr` doesn't contain `..` or absolute paths
- `saveReceiptBuffer`: Same
- `openReceipt`: Validate resolved path starts with `accountingFolder`
- `openPdf`: Same
- `scanReceipt`: Validate path is within accounting folder (or accept only relative paths)

Additionally, validate `formatStr` contains only safe filename characters (alphanumeric, hyphens, underscores, dots):

```typescript
function assertSafeFilename(name: string): void {
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
    throw new Error('Invalid filename: contains unsafe characters')
  }
}
```

---

## Medium — Missing Input Validation on IPC Handlers

### 1. No type checks on `year` parameters

**Affected:** `transactions:list`, `invoices:list`, `yearEnd:get`, `yearEnd:upsert`, `yearEnd:finalize`, `exports:yearEndPdf`, `exports:excel`

All accept `year: number` but never validate it actually is a number. If the renderer sends `undefined` or a string, `year.toString()` could produce `"undefined"` or unexpected values.

**Fix:** Add at the top of each handler:
```typescript
if (!Number.isInteger(year) || year < 2000 || year > 2100) {
  throw new Error('Invalid year parameter')
}
```

### 2. No amount validation on `transactions:create`

(`src/main/ipc/transactions.ts:56-87`)

The `amount` field is not validated as positive. The spec says amounts are "always positive." The DB has `REAL NOT NULL` but no `CHECK(amount > 0)`.

**Fix:** Add validation before INSERT:
```typescript
if (typeof data.amount !== 'number' || data.amount <= 0) {
  throw new Error('Amount must be a positive number')
}
```

### 3. No `business_use_percent` validation on `transactions:create`

The `assets:create` handler validates BUP is 1-100 integer, but `transactions:create` does not validate it.

**Fix:** Add the same validation as in `assets:create`.

---

## Low — Electron Configuration

### 1. `sandbox: false` (`src/main/index.ts:27`)

The preload script runs without sandbox. While this is common in Electron apps that need Node.js APIs in the preload, enabling sandbox is recommended when possible. The preload only uses `ipcRenderer` (no fs/path), so sandbox may be feasible.

**Assessment:** Low priority. Context isolation is enabled, which is the more critical setting. Sandbox would be an additional layer.

**Action:** Test with `sandbox: true` — if it works, enable it.

### 2. Non-context-isolated fallback in preload (`src/preload/index.ts:136-141`)

```typescript
} else {
  // @ts-ignore
  window.electron = electronAPI
  // @ts-ignore
  window.api = api
}
```

This `else` branch exposes APIs directly on `window` when context isolation is disabled. This should never happen in production.

**Action:** Remove the `else` branch entirely, or replace with an error throw.

### 3. `notarize: false` in electron-builder.yml

Expected during development. Must be enabled before distributing the app to users (macOS Gatekeeper will block non-notarized apps).

**Action:** Enable notarization before v1 release.

---

## Good Practices Already in Place

These are worth preserving during the overhaul:

1. **Parameterized queries** — All SQL uses `db.prepare()` with parameter binding. No string interpolation in SQL values.
2. **Context isolation** — Enabled, separating renderer from main process.
3. **safeStorage for secrets** — Gemini API key encrypted via OS-level keychain (`src/main/lib/secure-secrets.ts`).
4. **No `nodeIntegration`** — Renderer has no direct Node.js access.
5. **`setWindowOpenHandler`** — External URLs opened in system browser, not Electron window.
6. **Soft deletes** — Data never physically destroyed, preserving audit trail.
7. **Transaction wrapping** — Multi-step operations (payment, asset sale) use `db.transaction()`.
8. **Foreign keys enforced** — `PRAGMA foreign_keys = ON` on every DB connection.

---

## Implementation Priority

1. **Column allowlists** (Critical) — 30 min, prevents potential data corruption
2. **Path containment** (High) — 30 min, prevents directory traversal
3. **Input validation** (Medium) — 20 min, prevents edge-case bugs
4. **Remove preload fallback** (Low) — 5 min
5. **Test sandbox mode** (Low) — 15 min

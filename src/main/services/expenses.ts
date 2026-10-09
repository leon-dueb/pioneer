import type Database from 'better-sqlite3'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Category, Settings, Transaction } from '../../shared/types'
import type { PaymentInput, SaveExpenseInput } from '../../shared/contracts'
import { validateSaveExpenseInput, assertPaymentInput, assertYear } from '../lib/validation'
import { resolveAccountForPayment } from '../lib/invoice-utils'
import { assertPathWithin, assertSafeFilename } from '../lib/path-safety'
import { assertYearOpen, assertYearsOpenFrom, yearOf } from './period-guards'

export type ExpenseServiceDeps = {
  db: Database.Database
  folder: string
  accounts: Settings['accounts'] | (() => Settings['accounts'])
  categories: Category[] | (() => Category[])
}

const ALLOWED_RECEIPT_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'])
const MAX_RECEIPT_BYTES = 25 * 1024 * 1024

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function createExpenseService(deps: ExpenseServiceDeps): {
  saveExpense: (input: SaveExpenseInput) => Transaction
  recordPayment: (id: number, payment: PaymentInput) => Transaction
  undoPayment: (id: number) => Transaction
} {
  const { db, folder } = deps

  function resolveAccounts(): Settings['accounts'] {
    return typeof deps.accounts === 'function' ? deps.accounts() : deps.accounts
  }

  function resolveCategories(): Category[] {
    return typeof deps.categories === 'function' ? deps.categories() : deps.categories
  }

  function findCategoryOrThrow(name: string): Category {
    const category = resolveCategories().find((entry) => entry.name === name)
    if (!category) {
      throw new Error(`Unknown category: ${name}`)
    }
    return category
  }

  function getTransaction(id: number): Transaction {
    const row = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL')
      .get(id) as Transaction | undefined
    if (!row) {
      throw new Error('Transaction not found')
    }
    return row
  }

  /** Mirrors transactions.ts's nextReceiptNumber, but against the injected `db` so the service
   * stays testable with an isolated in-memory db (see invoice-utils.ts's own convention). */
  function nextReceiptNumber(year: number): number {
    const rows = db
      .prepare(
        `SELECT file_path FROM transactions WHERE file_path LIKE ? ORDER BY file_path DESC LIMIT 50`
      )
      .all(`${year}/REC/REC-${year}-%`) as Array<{ file_path: string }>

    let max = 0
    for (const row of rows) {
      const match = row.file_path.match(new RegExp(`REC-${year}-(\\d{3,})_`))
      if (!match) continue
      const candidate = Number.parseInt(match[1], 10)
      if (Number.isFinite(candidate) && candidate > max) {
        max = candidate
      }
    }
    return max + 1
  }

  function sanitizeBaseName(name: string): string {
    const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60)
    return cleaned || 'Beleg'
  }

  /** Same convention as transactions.ts's pickAndSaveReceipt/saveReceiptBuffer: {folder}/{year}/REC/…,
   * extension allowlist, 25MB limit, compose-then-validate filename. Written before the DB
   * transaction opens (matching that existing, non-transactional convention) so a later rollback
   * can at worst leave a harmless orphan file, never a DB row pointing at a missing one. */
  function saveReceipt(receipt: { name: string; base64: string }, documentDate: string): string {
    const year = Number(documentDate.slice(0, 4))
    const ext = path.extname(receipt.name).replace(/^\./, '').toLowerCase()
    if (!ALLOWED_RECEIPT_EXTENSIONS.has(ext)) {
      throw new Error('Dateityp nicht unterstuetzt. Bitte PDF oder Bild auswaehlen.')
    }

    const buffer = Buffer.from(receipt.base64, 'base64')
    if (buffer.byteLength > MAX_RECEIPT_BYTES) {
      throw new Error('Datei ist zu gross (max. 25 MB).')
    }

    const seq = nextReceiptNumber(year)
    const baseName = sanitizeBaseName(path.basename(receipt.name, path.extname(receipt.name)))
    const resolvedName = `REC-${year}-${String(seq).padStart(3, '0')}_${baseName}.${ext}`
    assertSafeFilename(resolvedName)

    const dir = path.join(folder, String(year), 'REC')
    mkdirSync(dir, { recursive: true })
    const absolutePath = path.join(dir, resolvedName)
    assertPathWithin(folder, absolutePath)
    writeFileSync(absolutePath, buffer)

    return path.posix.join(String(year), 'REC', resolvedName)
  }

  function assertPositiveIntegerUsefulLife(value: number): void {
    if (!Number.isInteger(value) || value < 1) {
      throw new Error('Useful life years must be a positive integer')
    }
  }

  function saveExpense(input: SaveExpenseInput): Transaction {
    validateSaveExpenseInput(input)

    // Written outside db.transaction() to match the established, non-atomic-with-the-DB file
    // write convention already used by transactions.ts's own receipt handlers.
    const filePath = input.receipt ? saveReceipt(input.receipt, input.document_date) : null

    const run = db.transaction((): Transaction => {
      if (input.id !== undefined) {
        const existing = getTransaction(input.id)
        if (existing.type !== 'expense' && existing.type !== 'capital_expenditure') {
          throw new Error(
            'Only expenses or capital expenditures can be edited through this service'
          )
        }

        // "Ordinary metadata edits preserve the existing payment state/date": this update never
        // touches payment_status, date (the payment date), account_name/account_type or
        // due_date — those are only ever set by recordPayment/undoPayment. It also never allows
        // flipping type (expense <-> capital_expenditure) or attaching/detaching an asset; both
        // are create-time-only decisions.
        // Guard both the row's current document year and, if it is changing, the new one — an
        // edit can move a row's own year, not just its amount.
        // An equipment purchase also carries depreciation into every later year.
        const assertOpen =
          existing.type === 'capital_expenditure' ? assertYearsOpenFrom : assertYearOpen
        assertOpen(db, yearOf(existing.document_date ?? existing.date))
        assertOpen(db, yearOf(input.document_date))

        let categoryName: string | null = existing.category_name
        let isDeductible = existing.is_deductible
        if (existing.type === 'expense') {
          if (input.category_name !== existing.category_name) {
            // Only re-snapshot the deduction flag when the category is explicitly changing.
            // Re-looking it up unconditionally would break re-saving an untouched old row whose
            // category was later renamed away in the categories store.
            const category = findCategoryOrThrow(input.category_name)
            categoryName = input.category_name
            isDeductible = category.is_deductible ? 1 : 0
          }
        }

        db.prepare(
          `UPDATE transactions
           SET amount = ?, document_date = ?, description = ?, category_name = ?, is_deductible = ?,
               business_use_percent = ?, project_id = ?, notes = ?
           WHERE id = ?`
        ).run(
          round2(input.amount),
          input.document_date,
          input.description,
          categoryName,
          isDeductible,
          input.business_use_percent,
          input.project_id,
          input.notes,
          existing.id
        )

        return getTransaction(existing.id)
      }

      // An equipment purchase depreciates in its own year and every later one.
      if (input.asset) assertYearsOpenFrom(db, yearOf(input.document_date))
      else assertYearOpen(db, yearOf(input.document_date))
      if (input.payment) {
        assertYearOpen(db, yearOf(input.payment.date))
      }

      const type = input.asset ? 'capital_expenditure' : 'expense'

      let categoryName: string | null = null
      let isDeductible = 0
      if (type === 'expense') {
        const category = findCategoryOrThrow(input.category_name)
        categoryName = input.category_name
        isDeductible = category.is_deductible ? 1 : 0
      }
      // For a capital-expenditure (asset-linked) row: category_name stays NULL and is_deductible
      // is forced to 0. The purchase is capitalised onto the asset, not expensed — it must never
      // also appear as an ordinary deductible expense line (proven by the atomicity test).

      const date = input.payment ? input.payment.date : input.document_date
      const paymentStatus = input.payment ? 'paid' : 'to_pay'
      const account = input.payment
        ? resolveAccountForPayment(resolveAccounts(), input.payment.account)
        : null

      const amount = round2(input.amount)

      const txResult = db
        .prepare(
          `INSERT INTO transactions
             (date, document_date, due_date, amount, type, business_use_percent, category_name,
              is_deductible, account_name, account_type, project_id, description, notes,
              file_path, payment_status, payment_date_inferred, invoice_id, ocr_raw)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL)`
        )
        .run(
          date,
          input.document_date,
          input.due_date,
          amount,
          type,
          input.business_use_percent,
          categoryName,
          isDeductible,
          account?.name ?? null,
          account?.type ?? null,
          input.project_id,
          input.description,
          input.notes,
          filePath,
          paymentStatus
        )
      const transactionId = txResult.lastInsertRowid as number

      if (input.asset) {
        assertPositiveIntegerUsefulLife(input.asset.useful_life_years)

        db.prepare(
          `INSERT INTO assets
             (name, purchase_price, purchase_date, useful_life_years, business_use_percent,
              description, file_path, status, purchase_transaction_id)
           VALUES (?, ?, ?, ?, ?, NULL, ?, 'active', ?)`
        ).run(
          input.asset.name,
          amount,
          input.document_date,
          input.asset.useful_life_years,
          input.business_use_percent,
          filePath,
          transactionId
        )
      }

      return getTransaction(transactionId)
    })

    return run()
  }

  function recordPayment(id: number, payment: PaymentInput): Transaction {
    assertPaymentInput(payment)
    assertYear(Number(payment.date.slice(0, 4)))

    const run = db.transaction((): Transaction => {
      const existing = getTransaction(id)
      if (existing.type !== 'expense' && existing.type !== 'capital_expenditure') {
        throw new Error('Only expenses or capital expenditures can be paid through this service')
      }
      // A legacy pre-migration-9 row with payment_status IS NULL meant "paid, unknown date" (see
      // migrations.ts's migrateV9 comment) — treated as already paid for this guard, same as an
      // explicit 'paid' row, so a caller cannot silently double-record a payment onto one.
      if (existing.payment_status === 'paid' || existing.payment_status === null) {
        throw new Error('This expense is already paid')
      }
      assertYear(Number((existing.date ?? existing.document_date ?? payment.date).slice(0, 4)))
      // Only the payment's own year is guarded — never the document year: paying a December
      // bill in January must stay possible even though December itself is already closed.
      assertYearOpen(db, yearOf(payment.date))

      const account = resolveAccountForPayment(resolveAccounts(), payment.account)

      db.prepare(
        `UPDATE transactions
         SET payment_status = 'paid', date = ?, account_name = ?, account_type = ?, payment_date_inferred = 0
         WHERE id = ?`
      ).run(payment.date, account.name, account.type, id)

      return getTransaction(id)
    })

    return run()
  }

  function undoPayment(id: number): Transaction {
    const run = db.transaction((): Transaction => {
      const existing = getTransaction(id)
      if (existing.type !== 'expense' && existing.type !== 'capital_expenditure') {
        throw new Error(
          'Only expenses or capital expenditures can undo payment through this service'
        )
      }
      // Legacy NULL-status rows are explicitly rejected rather than guessed at: they never went
      // through recordPayment, so there is no reliable account/date metadata to revert from.
      if (existing.payment_status !== 'paid') {
        throw new Error('Only paid expenses can undo payment')
      }
      // Guards the year the cash effect being removed actually happened in — never
      // document_date's year, for the same reason as recordPayment above.
      assertYearOpen(db, yearOf(existing.date))

      // date reverts to document_date (never invented); due_date is left untouched entirely —
      // undo must not clear or invent a due date.
      db.prepare(
        `UPDATE transactions
         SET payment_status = 'to_pay', date = document_date, account_name = NULL, account_type = NULL,
             payment_date_inferred = 0
         WHERE id = ?`
      ).run(id)

      return getTransaction(id)
    })

    return run()
  }

  return { saveExpense, recordPayment, undoPayment }
}

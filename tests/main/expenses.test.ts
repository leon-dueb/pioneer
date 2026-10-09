import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { createExpenseService } from '../../src/main/services/expenses'
import type { Settings, Category } from '../../src/shared/types'
import type { SaveExpenseInput } from '../../src/shared/contracts'

const VALID_ACCOUNTS: Settings['accounts'] = [
  { name: 'Geschäftskonto', type: 'business', is_default: true },
  { name: 'Privatkonto', type: 'private', is_default: true }
]

const VALID_CATEGORIES: Category[] = [
  { name: 'Software', is_deductible: true, is_archived: false },
  { name: 'Steuern/AHV', is_deductible: false, is_archived: false }
]

function baseInput(overrides: Partial<SaveExpenseInput> = {}): SaveExpenseInput {
  return {
    document_date: '2026-03-01',
    due_date: null,
    amount: 100,
    description: 'Testausgabe',
    category_name: 'Software',
    business_use_percent: 100,
    project_id: null,
    notes: null,
    payment: null,
    ...overrides
  }
}

function syntheticPdf(marker: string): Buffer {
  return Buffer.from(`%PDF-1.4\n% synthetic fixture ${marker}\n%%EOF\n`)
}

test('expenses: saveExpense with no payment lands as to_pay with date equal to document_date', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const expense = saveExpense(baseInput())

    assert.equal(expense.payment_status, 'to_pay')
    assert.equal(expense.date, expense.document_date)
    assert.equal(expense.document_date, '2026-03-01')
    assert.equal(expense.type, 'expense')
    assert.equal(expense.account_name, null)
    assert.equal(expense.account_type, null)
    assert.equal(expense.payment_date_inferred, 0)
  })
})

test('expenses: saveExpense with a payment creates it already paid with the resolved account', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const expense = saveExpense(
      baseInput({ payment: { date: '2026-03-05', account: 'business', notes: null } })
    )

    assert.equal(expense.payment_status, 'paid')
    assert.equal(expense.date, '2026-03-05')
    assert.equal(expense.document_date, '2026-03-01')
    assert.equal(expense.account_name, 'Geschäftskonto')
    assert.equal(expense.account_type, 'business')
  })
})

test('expenses: recordPayment: paying next year retains the original bill date', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense, recordPayment } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const bill = saveExpense(baseInput({ document_date: '2026-12-20' }))
    assert.equal(bill.payment_status, 'to_pay')

    const paid = recordPayment(bill.id, { date: '2027-01-05', account: 'private' })

    assert.equal(paid.document_date, '2026-12-20', 'document_date must never change')
    assert.equal(paid.date, '2027-01-05')
    assert.equal(paid.account_type, 'private')
    assert.equal(paid.account_name, 'Privatkonto')
    assert.equal(paid.payment_status, 'paid')
  })
})

test('expenses: recordPayment resolves the correct account for a private payment', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense, recordPayment } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const bill = saveExpense(baseInput())
    const paid = recordPayment(bill.id, { date: '2026-03-10', account: 'private' })

    assert.equal(paid.account_name, 'Privatkonto')
    assert.equal(paid.account_type, 'private')
  })
})

test('expenses: recordPayment rejects a transaction already paid, or with legacy null payment_status', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense, recordPayment } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const bill = saveExpense(
      baseInput({ payment: { date: '2026-03-05', account: 'business', notes: null } })
    )
    assert.throws(
      () => recordPayment(bill.id, { date: '2026-03-06', account: 'private' }),
      /already paid|paid/i
    )

    // Simulate a pre-migration-9-style legacy row (payment_status NULL meant "paid, unknown date").
    const legacyResult = db
      .prepare(
        `INSERT INTO transactions
           (date, document_date, amount, type, business_use_percent, category_name, is_deductible, payment_status, payment_date_inferred)
         VALUES ('2025-05-01', '2025-05-01', 50, 'expense', 100, 'Software', 1, NULL, 1)`
      )
      .run()
    const legacyId = legacyResult.lastInsertRowid as number

    assert.throws(
      () => recordPayment(legacyId, { date: '2026-03-06', account: 'private' }),
      /paid/i
    )
  })
})

test('expenses: undoPayment rejects a legacy null-status row explicitly rather than guessing', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { undoPayment } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const legacyResult = db
      .prepare(
        `INSERT INTO transactions
           (date, document_date, amount, type, business_use_percent, category_name, is_deductible, payment_status, payment_date_inferred)
         VALUES ('2025-05-01', '2025-05-01', 50, 'expense', 100, 'Software', 1, NULL, 1)`
      )
      .run()
    const legacyId = legacyResult.lastInsertRowid as number

    assert.throws(() => undoPayment(legacyId), /paid/i)
  })
})

test('expenses: saveExpense round-trips mixed business use between 1 and 100 and rejects out-of-range values', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const expense = saveExpense(baseInput({ business_use_percent: 37 }))
    assert.equal(expense.business_use_percent, 37)

    assert.throws(
      () => saveExpense(baseInput({ business_use_percent: 0 })),
      /business use percent/i
    )
    assert.throws(
      () => saveExpense(baseInput({ business_use_percent: 101 })),
      /business use percent/i
    )
  })
})

test('expenses: saveExpense snapshots the category is_deductible flag at save time; a later rename does not retroactively change the old row', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    let categories = [...VALID_CATEGORIES]
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: () => categories
    })

    const deductibleExpense = saveExpense(baseInput({ category_name: 'Software' }))
    assert.equal(deductibleExpense.is_deductible, 1)

    // Simulate the category being edited to non-deductible afterward.
    categories = categories.map((c) => (c.name === 'Software' ? { ...c, is_deductible: false } : c))

    const newExpense = saveExpense(baseInput({ category_name: 'Software' }))
    assert.equal(
      newExpense.is_deductible,
      0,
      'a fresh save must reflect the current category state'
    )

    const reloadedOld = db
      .prepare('SELECT is_deductible FROM transactions WHERE id = ?')
      .get(deductibleExpense.id) as { is_deductible: number }
    assert.equal(reloadedOld.is_deductible, 1, 'the old row must not be retroactively reclassified')
  })
})

test('expenses: saveExpense rejects an unknown category name', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    assert.throws(() => saveExpense(baseInput({ category_name: 'Nicht existent' })), /category/i)
  })
})

test('expenses: saveExpense rejects a non-positive amount and an invalid calendar date', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    assert.throws(() => saveExpense(baseInput({ amount: 0 })), /positive/i)
    assert.throws(() => saveExpense(baseInput({ amount: -5 })), /positive/i)
    assert.throws(() => saveExpense(baseInput({ document_date: '2026-13-40' })), /date/i)
  })
})

test('expenses: recordPayment then undoPayment returns the row to its original unpaid shape', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense, recordPayment, undoPayment } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const created = saveExpense(baseInput({ due_date: '2026-04-01' }))
    assert.equal(created.payment_status, 'to_pay')

    const paid = recordPayment(created.id, { date: '2026-03-15', account: 'business' })
    assert.equal(paid.payment_status, 'paid')

    const reverted = undoPayment(created.id)
    assert.equal(reverted.payment_status, 'to_pay')
    assert.equal(reverted.date, reverted.document_date)
    assert.equal(reverted.account_name, null)
    assert.equal(reverted.account_type, null)
    assert.equal(reverted.document_date, created.document_date)
    assert.equal(reverted.due_date, created.due_date, 'due_date must never be invented or cleared')
  })
})

test('expenses: saveExpense with a linked asset creates the capital_expenditure transaction and the asset row atomically, and it never doubles as a deductible expense', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const purchase = saveExpense(
      baseInput({
        amount: 2400,
        asset: { name: 'MacBook Pro', useful_life_years: 3 }
      })
    )

    assert.equal(purchase.type, 'capital_expenditure')
    assert.equal(purchase.category_name, null)
    assert.equal(purchase.is_deductible, 0)

    const asset = db
      .prepare('SELECT * FROM assets WHERE purchase_transaction_id = ?')
      .get(purchase.id) as {
      name: string
      purchase_price: number
      useful_life_years: number
      purchase_transaction_id: number
      status: string
    }
    assert.ok(asset, 'the linked asset row must exist')
    assert.equal(asset.name, 'MacBook Pro')
    assert.equal(asset.purchase_price, 2400)
    assert.equal(asset.useful_life_years, 3)
    assert.equal(asset.status, 'active')

    const expenseRows = db
      .prepare(
        "SELECT COUNT(*) as n FROM transactions WHERE type = 'expense' AND deleted_at IS NULL"
      )
      .get() as { n: number }
    assert.equal(
      expenseRows.n,
      0,
      'the purchase must not also exist as an ordinary deductible expense'
    )
  })
})

test('expenses: saveExpense with an asset rolls back both rows atomically when the asset leg fails validation', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    assert.throws(
      () =>
        saveExpense(
          baseInput({
            amount: 500,
            description: 'Broken purchase',
            asset: { name: 'Broken Asset', useful_life_years: 0 }
          })
        ),
      /useful life/i
    )

    const txCount = db
      .prepare("SELECT COUNT(*) as n FROM transactions WHERE description = 'Broken purchase'")
      .get() as { n: number }
    assert.equal(txCount.n, 0, 'no transaction row may survive a failed asset insert')

    const assetCount = db
      .prepare("SELECT COUNT(*) as n FROM assets WHERE name = 'Broken Asset'")
      .get() as {
      n: number
    }
    assert.equal(assetCount.n, 0, 'no asset row may survive its own failed validation')
  })
})

test('expenses: saveExpense in historical asset mode (past purchase date, no payment) never creates a current payment', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const purchase = saveExpense(
      baseInput({
        document_date: '2020-01-15',
        amount: 1200,
        payment: null,
        asset: { name: 'Old Monitor', useful_life_years: 5 }
      })
    )

    assert.equal(purchase.payment_status, 'to_pay')
    assert.equal(purchase.date, purchase.document_date)
    assert.equal(purchase.account_name, null)
  })
})

test('expenses: saveExpense update preserves the existing payment state/date for ordinary metadata edits, and never lets update flip payment fields', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const created = saveExpense(
      baseInput({ payment: { date: '2026-03-05', account: 'business', notes: null } })
    )
    assert.equal(created.payment_status, 'paid')

    const updated = saveExpense({
      ...baseInput(),
      id: created.id,
      amount: 250,
      description: 'Updated description'
    })

    assert.equal(updated.amount, 250)
    assert.equal(updated.description, 'Updated description')
    assert.equal(updated.payment_status, 'paid', 'ordinary edits must preserve payment state')
    assert.equal(updated.date, '2026-03-05', 'ordinary edits must preserve the payment date')
    assert.equal(updated.account_name, 'Geschäftskonto')
    assert.equal(updated.account_type, 'business')
  })
})

test('expenses: saveExpense update rejects a positive-entity-id mismatch (missing transaction)', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    assert.throws(() => saveExpense({ ...baseInput(), id: 999999 }), /not found/i)
  })
})

test('expenses: saveExpense persists an optional receipt to disk and links its file_path; the receipt is not required', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const withoutReceipt = saveExpense(baseInput())
    assert.equal(withoutReceipt.file_path, null)

    const withReceipt = saveExpense(
      baseInput({
        description: 'Mit Beleg',
        receipt: { name: 'beleg.pdf', base64: syntheticPdf('rec').toString('base64') }
      })
    )
    assert.ok(withReceipt.file_path, 'a receipt must be persisted and linked')
    assert.deepEqual(
      readFileSync(join(folder, withReceipt.file_path as string)),
      syntheticPdf('rec')
    )
  })
})

test('expenses: an asset purchase receipt is also saved onto the linked asset row (the receipt doubles as the asset document)', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const purchase = saveExpense(
      baseInput({
        amount: 900,
        asset: { name: 'iPad', useful_life_years: 4 },
        receipt: { name: 'rechnung.pdf', base64: syntheticPdf('ipad').toString('base64') }
      })
    )

    const asset = db
      .prepare('SELECT file_path FROM assets WHERE purchase_transaction_id = ?')
      .get(purchase.id) as { file_path: string | null }
    assert.equal(asset.file_path, purchase.file_path)
    assert.ok(asset.file_path)
  })
})

test('expenses: period guards (Task 7) — a closed year blocks saveExpense/recordPayment, but a December bill can still be paid in an open January', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    const { saveExpense, recordPayment } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    const bill = saveExpense(baseInput({ document_date: '2025-12-20' }))

    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2025, 1, '{}')"
    ).run()

    assert.throws(
      () => saveExpense(baseInput({ document_date: '2025-11-01' })),
      /2025|abgeschlossen/i,
      'creating a new expense in a closed year must be rejected'
    )
    assert.throws(
      () => saveExpense({ ...baseInput(), id: bill.id, amount: 999 }),
      /2025|abgeschlossen/i,
      'editing an existing row whose document year is closed must be rejected'
    )

    // The bill's own document year (2025) is closed, but paying it in 2026 must still work.
    const paid = recordPayment(bill.id, { date: '2026-01-05', account: 'business' })
    assert.equal(paid.payment_status, 'paid')
    assert.equal(paid.document_date, '2025-12-20')
  })
})

test('expenses: an equipment purchase is refused while a later year is closed', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    db.prepare(
      "INSERT INTO year_end_reports (year, revision, payload_json) VALUES (2027, 1, '{}')"
    ).run()
    const { saveExpense } = createExpenseService({
      db,
      folder,
      accounts: VALID_ACCOUNTS,
      categories: VALID_CATEGORIES
    })

    assert.throws(
      () =>
        saveExpense(
          baseInput({ amount: 2400, asset: { name: 'MacBook Pro', useful_life_years: 3 } })
        ),
      /2027 ist abgeschlossen/
    )
    // A plain expense in the open year is unaffected.
    assert.equal(saveExpense(baseInput()).type, 'expense')
  })
})

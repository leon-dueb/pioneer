import assert from 'node:assert/strict'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import {
  buildOverviewReport,
  computeYearEndFigures,
  buildYearEndReport,
  finalizeYearEndReport,
  listYearsWithData,
  unfinalizeYearEndReport
} from '../../src/main/services/reports'
import type { FakConfig } from '../../src/main/lib/ahv-rates'

const NO_FAK: FakConfig = { enabled: false, ratePercent: null }

function seedTx(
  db: import('better-sqlite3').Database,
  overrides: Partial<{
    type: string
    amount: number
    date: string
    document_date: string
    account_type: string
    category_name: string
    is_deductible: number
    business_use_percent: number
    payment_status: string | null
  }> = {}
): number {
  const row = {
    type: 'expense',
    amount: 25,
    date: '2026-06-01',
    document_date: '2026-06-01',
    account_type: null as string | null,
    category_name: 'Software',
    is_deductible: 1,
    business_use_percent: 100,
    payment_status: 'paid' as string | null,
    ...overrides
  }
  const result = db
    .prepare(
      `INSERT INTO transactions
         (date, document_date, amount, type, business_use_percent, category_name, is_deductible,
          account_type, payment_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      row.date,
      row.document_date,
      row.amount,
      row.type,
      row.business_use_percent,
      row.category_name,
      row.is_deductible,
      row.account_type,
      row.payment_status
    )
  return result.lastInsertRowid as number
}

test('reports: private funding does not become business revenue (overview)', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { type: 'income', amount: 1000, date: '2026-09-01', payment_status: null })
    seedTx(db, { type: 'private_einlage', amount: 500, date: '2026-09-01', payment_status: null })
    seedTx(db, { type: 'expense', amount: 100, account_type: 'private', date: '2026-09-01' })

    const r = buildOverviewReport(db, 2026)
    assert.equal(r.paidIncomeCents, 100000)
    assert.equal(r.paidExpenseCents, 10000)
    assert.equal(r.netCashCents, 90000)
  })
})

test('reports: overview excludes unpaid expenses and open invoices from cash totals but lists them as open', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { type: 'expense', amount: 60, payment_status: 'to_pay', date: '2026-06-01' })
    const customerResult = db.prepare("INSERT INTO customers (name) VALUES ('Kunde AG')").run()
    const customerId = customerResult.lastInsertRowid as number
    db.prepare(
      "INSERT INTO invoices (number, customer_id, date, status, total, currency, source, content_revision) VALUES ('INV-2026-001', ?, '2026-03-01', 'sent', 200, 'CHF', 'generated', 1)"
    ).run(customerId)

    const r = buildOverviewReport(db, 2026)
    assert.equal(r.paidExpenseCents, 0)
    assert.equal(r.openExpenseCents, 6000)
    assert.equal(r.openIncomeCents, 20000)
    assert.equal(r.openExpenses.length, 1)
    assert.equal(r.openIncome.length, 1)
  })
})

test('reports: a legacy null payment_status expense counts as paid, matching expenses.ts', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { amount: 40, payment_status: null, date: '2026-06-01' })
    const r = buildOverviewReport(db, 2026)
    assert.equal(r.paidExpenseCents, 4000)
  })
})

test('reports: computeYearEndFigures matches the golden fixture exactly, including mixed business use and a capital purchase', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { type: 'income', amount: 5000, date: '2026-03-01', payment_status: null })
    seedTx(db, {
      amount: 200,
      business_use_percent: 50,
      category_name: 'Telefon/Internet',
      date: '2026-04-01'
    })
    seedTx(db, {
      type: 'capital_expenditure',
      amount: 1200,
      category_name: null as unknown as string,
      is_deductible: 0,
      date: '2026-05-01'
    })
    db.prepare(
      "INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years, business_use_percent) VALUES ('Laptop', 1200, '2026-05-01', 3, 100)"
    ).run()

    const figures = computeYearEndFigures(db, 2026, {
      bankBalance: 3000,
      receivablesEnd: 0,
      supplierPayables: 0,
      previousReceivablesEnd: 0,
      previousSupplierPayables: 0
    })

    assert.equal(figures.incomeTotal, 5000)
    assert.equal(figures.deductibleExpensesGross, 200)
    assert.equal(figures.deductibleExpensesEffective, 100)
    assert.equal(figures.privateShareExpenses, 100)
    // annual depreciation = 1200/3 = 400; first year of ownership → full annual amount
    assert.equal(figures.depreciationTotal, 400)
    assert.equal(figures.formularUmsatz, 5000)
    assert.equal(figures.formularGeschaeftsausgabenBrutto, 600) // 200 + 400 + 0
    assert.equal(figures.formularGeschaeftsunkosten, 500) // 600 - 100
    assert.equal(figures.formularGewinn, 4500) // 5000 - 500
  })
})

test('reports: a business expense paid privately from a NON-deductible category never counts as an implicit private deposit (the fixed UI/export disagreement)', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    // "Steuern/AHV" is the shipped non-deductible category (see stores.ts DEFAULT_CATEGORIES).
    seedTx(db, {
      amount: 300,
      account_type: 'private',
      category_name: 'Steuern/AHV',
      is_deductible: 0,
      date: '2026-07-01'
    })

    const figures = computeYearEndFigures(db, 2026, {
      bankBalance: 0,
      receivablesEnd: 0,
      supplierPayables: 0,
      previousReceivablesEnd: 0,
      previousSupplierPayables: 0
    })

    assert.equal(
      figures.privateDepositsImplicit,
      0,
      'a non-deductible privately-paid expense must not inflate the implicit private deposit figure'
    )
  })
})

test('reports: buildOverviewReport.paidIncomeCents and buildYearEndReport.incomeCents agree exactly for the same year', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { type: 'income', amount: 750, date: '2026-08-01', payment_status: null })

    const overview = buildOverviewReport(db, 2026)
    const yearEnd = buildYearEndReport(db, 2026, NO_FAK)
    assert.equal(overview.paidIncomeCents, yearEnd.incomeCents)
  })
})

test('reports: finalize freezes a versioned payload; unfinalize reopens without deleting the archive; refinalizing keeps the prior version', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { type: 'income', amount: 1000, date: '2026-01-15', payment_status: null })

    const live = buildYearEndReport(db, 2026, NO_FAK)
    assert.equal(live.finalisedAt, null)
    assert.equal(live.sourceRevision, 0)

    const finalised = finalizeYearEndReport(db, 2026, NO_FAK)
    assert.notEqual(finalised.finalisedAt, null)
    assert.equal(finalised.sourceRevision, 1)
    assert.equal(finalised.formCents, live.formCents)

    // Reading again returns the exact frozen payload, not a fresh live recomputation.
    const reread = buildYearEndReport(db, 2026, NO_FAK)
    assert.deepEqual(reread, finalised)

    // Mutating the books after finalisation must not change the frozen payload.
    seedTx(db, { type: 'income', amount: 999999, date: '2026-01-16', payment_status: null })
    const stillFrozen = buildYearEndReport(db, 2026, NO_FAK)
    assert.deepEqual(stillFrozen, finalised)

    unfinalizeYearEndReport(db, 2026)
    const reopened = buildYearEndReport(db, 2026, NO_FAK)
    assert.equal(reopened.finalisedAt, null, 'reopening returns to a live projection')
    assert.notEqual(
      reopened.incomeCents,
      finalised.incomeCents,
      'the live projection now reflects the income added after finalisation'
    )

    const refinalised = finalizeYearEndReport(db, 2026, NO_FAK)
    assert.equal(
      refinalised.sourceRevision,
      2,
      'refinalising creates a new revision, not revision 1 again'
    )

    const archivedFirstVersion = db
      .prepare('SELECT payload_json FROM year_end_reports WHERE year = 2026 AND revision = 1')
      .get() as { payload_json: string }
    assert.ok(archivedFirstVersion, 'the first version must remain archived, not deleted')
    const archivedPayload = JSON.parse(archivedFirstVersion.payload_json) as { formCents: number }
    assert.equal(archivedPayload.formCents, finalised.formCents)
  })
})

test('reports: secondaryEstimates is unavailable by default and reflects the configured FAK rate once set', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { type: 'income', amount: 10000, date: '2026-03-01', payment_status: null })

    const withoutFak = buildYearEndReport(db, 2026, NO_FAK)
    assert.equal(withoutFak.secondaryEstimates.fak.available, false)
    // AHV has its own verified 2026 table regardless of the FAK setting.
    assert.equal(withoutFak.secondaryEstimates.ahv.available, true)

    const withFak = buildYearEndReport(db, 2026, { enabled: true, ratePercent: 1.4 })
    assert.equal(withFak.secondaryEstimates.fak.available, true)
    if (withFak.secondaryEstimates.fak.available) {
      assert.equal(withFak.secondaryEstimates.fak.rate, 0.014)
      assert.equal(
        withFak.secondaryEstimates.fak.contribution,
        Math.round((withFak.formCents / 100) * 0.014 * 100) / 100
      )
    }

    // A finalised payload freezes whatever FAK config was active at finalize time.
    const finalised = finalizeYearEndReport(db, 2026, { enabled: true, ratePercent: 1.4 })
    assert.equal(finalised.secondaryEstimates.fak.available, true)
    const stillFrozenAfterDisabling = buildYearEndReport(db, 2026, NO_FAK)
    assert.equal(
      stillFrozenAfterDisabling.secondaryEstimates.fak.available,
      true,
      'the frozen payload must not silently pick up a later settings change'
    )
  })
})

test('reports: years lists each year with live records, newest first, and skips deleted ones', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    assert.deepEqual(listYearsWithData(db), [])

    seedTx(db, { date: '2024-03-01', document_date: '2024-03-01' })
    seedTx(db, { date: '2024-11-01', document_date: '2024-11-01' })
    const deletedTx = seedTx(db, { date: '2019-05-01', document_date: '2019-05-01' })
    db.prepare('UPDATE transactions SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(deletedTx)
    db.prepare("INSERT INTO customers (id, name) VALUES (1, 'Kunde')").run()
    db.prepare(
      "INSERT INTO invoices (number, customer_id, date) VALUES ('INV-2026-1', 1, '2026-02-01')"
    ).run()
    db.prepare("INSERT INTO time_entries (date, minutes) VALUES ('2021-07-01', 30)").run()
    db.prepare(
      `INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years)
       VALUES ('Laptop', 1800, '2022-01-15', 3)`
    ).run()

    assert.deepEqual(listYearsWithData(db), [2026, 2024, 2022, 2021])
  })
})

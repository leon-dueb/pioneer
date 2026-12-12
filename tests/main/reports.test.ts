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
import { sellAsset } from '../../src/main/services/assets'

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

test('reports: overview monthly covers all 12 months and sums to the yearly paid totals', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { type: 'income', amount: 1000.05, date: '2026-01-01', payment_status: null })
    seedTx(db, { type: 'income', amount: 250, date: '2026-12-31', payment_status: null })
    seedTx(db, { type: 'income', amount: 300, date: '2026-03-15', payment_status: null })
    seedTx(db, { type: 'expense', amount: 40.1, date: '2026-01-01' })
    seedTx(db, { type: 'expense', amount: 60, date: '2026-12-31', account_type: 'private' })
    seedTx(db, { type: 'capital_expenditure', amount: 1200, date: '2026-03-02' })
    seedTx(db, { type: 'expense', amount: 15, date: '2026-07-01', payment_status: null })
    // Excluded exactly as in the yearly totals.
    seedTx(db, { type: 'expense', amount: 70, date: '2026-05-01', payment_status: 'to_pay' })
    seedTx(db, { type: 'private_einlage', amount: 500, date: '2026-05-01', payment_status: null })
    seedTx(db, { type: 'private_entnahme', amount: 80, date: '2026-05-01', payment_status: null })
    seedTx(db, { type: 'income', amount: 999, date: '2025-12-31', payment_status: null })
    seedTx(db, { type: 'expense', amount: 999, date: '2027-01-01' })
    const deleted = seedTx(db, { type: 'income', amount: 777, date: '2026-05-01' })
    db.prepare('UPDATE transactions SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(deleted)

    const r = buildOverviewReport(db, 2026)
    assert.deepEqual(
      r.monthly.map((m) => m.month),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    )
    assert.equal(
      r.monthly.reduce((sum, m) => sum + m.incomeCents, 0),
      r.paidIncomeCents
    )
    assert.equal(
      r.monthly.reduce((sum, m) => sum + m.expenseCents, 0),
      r.paidExpenseCents
    )
    assert.equal(r.paidIncomeCents, 155005)
    assert.equal(r.paidExpenseCents, 131510)

    const byMonth = new Map(r.monthly.map((m) => [m.month, m]))
    assert.deepEqual(byMonth.get(1), { month: 1, incomeCents: 100005, expenseCents: 4010 })
    assert.deepEqual(byMonth.get(3), { month: 3, incomeCents: 30000, expenseCents: 120000 })
    assert.deepEqual(byMonth.get(7), { month: 7, incomeCents: 0, expenseCents: 1500 })
    assert.deepEqual(byMonth.get(12), { month: 12, incomeCents: 25000, expenseCents: 6000 })
    for (const month of [2, 4, 5, 6, 8, 9, 10, 11]) {
      assert.deepEqual(byMonth.get(month), { month, incomeCents: 0, expenseCents: 0 })
    }
  })
})

test('reports: overview monthly is all zeros for a year without data', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    const r = buildOverviewReport(db, 2026)
    assert.equal(r.monthly.length, 12)
    assert.ok(r.monthly.every((m) => m.incomeCents === 0 && m.expenseCents === 0))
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
    // "Steuern" is the shipped non-deductible category (see stores.ts DEFAULT_CATEGORIES).
    seedTx(db, {
      amount: 300,
      account_type: 'private',
      category_name: 'Steuern',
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

test('reports: booked AHV is a business expense, and the AHV estimate adds it back to the profit', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { type: 'income', amount: 42000, date: '2026-03-01', payment_status: null })
    seedTx(db, { amount: 3000, category_name: 'AHV/IV/EO', is_deductible: 1, date: '2026-04-10' })

    const report = buildYearEndReport(db, 2026, { enabled: true, ratePercent: 1.4 })
    // The contribution lowers the Formular 14 profit ...
    assert.equal(report.formCents, 3900000)
    // ... but the Ausgleichskasse assesses 39'000 + 3'000 = 42'000, which is 6.976 %.
    const { ahv, fak } = report.secondaryEstimates
    assert.deepEqual(ahv, {
      available: true,
      rate: 0.06976,
      contribution: 2929.92,
      atMinimum: false
    })
    assert.deepEqual(fak, { available: true, rate: 0.014, contribution: 588 })
    assert.deepEqual(
      report.warnings.filter((w) => w.includes('AHV')),
      []
    )
  })
})

test('reports: AHV still booked as non-deductible is flagged in the year-end checks', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    seedTx(db, { amount: 800, category_name: 'Steuern/AHV', is_deductible: 0, date: '2026-04-10' })
    seedTx(db, { amount: 900, category_name: 'Steuern/AHV', is_deductible: 0, date: '2026-07-10' })
    seedTx(db, { amount: 500, category_name: 'Steuern', is_deductible: 0, date: '2026-07-10' })

    const report = buildYearEndReport(db, 2026, NO_FAK)
    const ahvWarnings = report.warnings.filter((w) => w.includes('AHV-Kategorie'))
    assert.equal(ahvWarnings.length, 1)
    assert.match(ahvWarnings[0], /^2 Buchungen in einer nicht abzugsfähigen AHV-Kategorie/)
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

test("reports: selling an asset later never changes a finalised earlier year's net worth", async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    // CHF 5000 over 5 years: book value 4000 at the end of 2024, 3000 at the end of 2025.
    const assetId = Number(
      db
        .prepare(
          "INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years) VALUES ('Maschine', 5000, '2024-03-01', 5)"
        )
        .run().lastInsertRowid
    )
    db.prepare(
      'INSERT INTO year_end_snapshots (year, bank_balance, receivables_end, supplier_payables) VALUES (2025, 10000, 0, 0)'
    ).run()
    const manual = {
      bankBalance: 10000,
      receivablesEnd: 0,
      supplierPayables: 0,
      previousReceivablesEnd: 0,
      previousSupplierPayables: 0
    }

    const before = computeYearEndFigures(db, 2025, manual)
    assert.equal(before.activeAssetsBookValue, 3000)
    assert.equal(before.netWorth, 13000)
    const frozen = finalizeYearEndReport(db, 2025, NO_FAK)

    sellAsset(db, assetId, '2026-06-30', 2000, () => ({ name: 'Geschäftskonto', type: 'business' }))

    const after = computeYearEndFigures(db, 2025, manual)
    assert.equal(
      after.activeAssetsBookValue,
      3000,
      'the asset was still on the books on 31.12.2025'
    )
    assert.equal(after.netWorth, before.netWorth)
    const frozenNetWorth = frozen.rows.find((row) => row.id === 'net-worth')?.amountCents
    assert.equal(frozenNetWorth, 1300000, 'the live recomputation still matches the frozen report')

    const saleYear = computeYearEndFigures(db, 2026, manual)
    assert.equal(saleYear.activeAssetsBookValue, 0, 'the sale year no longer carries the asset')
    assert.equal(saleYear.netWorth, 10000)
  })
})

test('reports: selling an asset books proceeds minus the remaining book value, not the gross proceeds', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    // CHF 3000 over 3 years from 2025: 1000 in 2025, then half a year (500) in the 2026 sale year,
    // which leaves 1500 on the books.
    const assetId = Number(
      db
        .prepare(
          "INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years) VALUES ('Laptop', 3000, '2025-02-01', 3)"
        )
        .run().lastInsertRowid
    )
    sellAsset(db, assetId, '2026-06-30', 1200, () => ({ name: 'Geschäftskonto', type: 'business' }))

    const figures = computeYearEndFigures(db, 2026, {
      bankBalance: 0,
      receivablesEnd: 0,
      supplierPayables: 0,
      previousReceivablesEnd: 0,
      previousSupplierPayables: 0
    })
    assert.equal(figures.incomeTotal, 1200)
    assert.equal(figures.depreciationTotal, 500)
    assert.equal(figures.disposedAssetsBookValue, 1500)
    // 1200 proceeds − 500 depreciation − 1500 written off = a loss of 800.
    assert.equal(figures.formularGewinn, -800)

    const report = buildYearEndReport(db, 2026, NO_FAK)
    assert.equal(report.rows.find((row) => row.id === 'restbuchwert-abgang')?.amountCents, 150000)
  })
})

test('reports: a partly private asset books only the business share of its sale proceeds', async () => {
  await withBooks(async ({ db }) => {
    migrateDatabase(db)
    const assetId = Number(
      db
        .prepare(
          `INSERT INTO assets (name, purchase_price, purchase_date, useful_life_years, business_use_percent)
           VALUES ('Handy', 1000, '2025-01-10', 2, 60)`
        )
        .run().lastInsertRowid
    )
    sellAsset(db, assetId, '2026-03-01', 500, () => ({ name: 'Geschäftskonto', type: 'business' }))

    const sale = db
      .prepare("SELECT amount, description FROM transactions WHERE type = 'income'")
      .get() as { amount: number; description: string }
    assert.equal(sale.amount, 300)
    assert.equal(sale.description, 'Verkauf: Handy (Geschäftsanteil 60 %)')
  })
})

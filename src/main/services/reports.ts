import type Database from 'better-sqlite3'
import type { Asset, Transaction } from '../../shared/types'
import type {
  OpenReportRow,
  OverviewMonth,
  OverviewReport,
  YearEndReport,
  YearEndReportLine
} from '../../shared/contracts'
import { assetsBookValueAtYearEnd, calculateDepreciation } from '../../shared/depreciation'
import {
  AHV_CATEGORY_NAME,
  estimateAhvSelfEmployed,
  estimateFakThurgau,
  type FakConfig
} from '../lib/ahv-rates'

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function toCents(value: number): number {
  return Math.round(value * 100)
}

// ─── Years with data (year switcher) ──────────────────────────────

/**
 * Every year, newest first, that holds at least one non-deleted transaction, invoice, time entry
 * or asset, so the year switcher can offer the years the books actually cover.
 */
export function listYearsWithData(db: Database.Database): number[] {
  const rows = db
    .prepare(
      `SELECT DISTINCT CAST(substr(day, 1, 4) AS INTEGER) AS year
       FROM (
         SELECT date AS day FROM transactions WHERE deleted_at IS NULL
         UNION ALL SELECT date FROM invoices WHERE deleted_at IS NULL
         UNION ALL SELECT date FROM time_entries WHERE deleted_at IS NULL
         UNION ALL SELECT purchase_date FROM assets WHERE deleted_at IS NULL
       )
       WHERE day GLOB '[0-9][0-9][0-9][0-9]-*'
       ORDER BY year DESC`
    )
    .all() as Array<{ year: number }>
  return rows.map((row) => row.year)
}

// ─── Overview — paid cash figures (dashboard) ─────────────────────

/**
 * The one shared cash-flow computation behind the overview. Paid income/expense are summed by
 * `date` (payment date for a paid row, document date for a still-open one — see Task 5), in
 * integer Rappen, excluding private transfers entirely so they never inflate business cash flow.
 */
const PAID_INCOME_WHERE = `type = 'income' AND date >= ? AND date < ? AND deleted_at IS NULL`

// NULL payment_status is a legacy pre-Task-5 row: migration 9 backfilled it to mean
// "paid, unknown date" (see migrations.ts), so it counts as paid here too.
const PAID_EXPENSE_WHERE = `type IN ('expense', 'capital_expenditure')
         AND (payment_status = 'paid' OR payment_status IS NULL)
         AND date >= ? AND date < ? AND deleted_at IS NULL`

/** Sums per calendar month with the exact WHERE clause of the yearly total, so the 12 months
 * always add up to it. */
function monthlyCents(
  db: Database.Database,
  where: string,
  yearStart: string,
  yearEnd: string
): Map<number, number> {
  const rows = db
    .prepare(
      `SELECT CAST(substr(date, 6, 2) AS INTEGER) as month,
              SUM(CAST(ROUND(amount * 100) AS INTEGER)) as cents
       FROM transactions
       WHERE ${where}
       GROUP BY month`
    )
    .all(yearStart, yearEnd) as Array<{ month: number; cents: number }>
  return new Map(rows.map((row) => [row.month, row.cents]))
}

export function buildOverviewReport(db: Database.Database, year: number): OverviewReport {
  const yearStart = `${year}-01-01`
  const yearEnd = `${year + 1}-01-01`

  const paidIncome = db
    .prepare(
      `SELECT COALESCE(SUM(CAST(ROUND(amount * 100) AS INTEGER)), 0) as cents
       FROM transactions
       WHERE ${PAID_INCOME_WHERE}`
    )
    .get(yearStart, yearEnd) as { cents: number }

  const paidExpense = db
    .prepare(
      `SELECT COALESCE(SUM(CAST(ROUND(amount * 100) AS INTEGER)), 0) as cents
       FROM transactions
       WHERE ${PAID_EXPENSE_WHERE}`
    )
    .get(yearStart, yearEnd) as { cents: number }

  const incomeByMonth = monthlyCents(db, PAID_INCOME_WHERE, yearStart, yearEnd)
  const expenseByMonth = monthlyCents(db, PAID_EXPENSE_WHERE, yearStart, yearEnd)
  const monthly: OverviewMonth[] = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    incomeCents: incomeByMonth.get(index + 1) ?? 0,
    expenseCents: expenseByMonth.get(index + 1) ?? 0
  }))

  const openInvoiceRows = db
    .prepare(
      `SELECT i.id as id, i.number as number, i.total as total, i.due_date as due_date,
              c.name as customer_name
       FROM invoices i
       LEFT JOIN customers c ON c.id = i.customer_id
       WHERE i.status = 'sent' AND i.deleted_at IS NULL
       ORDER BY i.date ASC`
    )
    .all() as Array<{
    id: number
    number: string
    total: number
    due_date: string | null
    customer_name: string | null
  }>
  const openIncome: OpenReportRow[] = openInvoiceRows.map((row) => ({
    id: `invoice:${row.id}`,
    label: `${row.number} · ${row.customer_name ?? 'Unbekannter Kunde'}`,
    amountCents: toCents(row.total),
    dueDate: row.due_date
  }))

  const openExpenseRows = db
    .prepare(
      `SELECT id, description, category_name, amount, due_date
       FROM transactions
       WHERE type IN ('expense', 'capital_expenditure')
         AND payment_status IN ('to_pay', 'overdue')
         AND deleted_at IS NULL
       ORDER BY date ASC`
    )
    .all() as Array<{
    id: number
    description: string | null
    category_name: string | null
    amount: number
    due_date: string | null
  }>
  const openExpenses: OpenReportRow[] = openExpenseRows.map((row) => ({
    id: `transaction:${row.id}`,
    label: row.description ?? row.category_name ?? 'Ausgabe',
    amountCents: toCents(row.amount),
    dueDate: row.due_date
  }))

  return {
    year,
    paidIncomeCents: paidIncome.cents,
    paidExpenseCents: paidExpense.cents,
    netCashCents: paidIncome.cents - paidExpense.cents,
    openIncomeCents: openIncome.reduce((sum, row) => sum + row.amountCents, 0),
    openExpenseCents: openExpenses.reduce((sum, row) => sum + row.amountCents, 0),
    openIncome,
    openExpenses,
    monthly
  }
}

// ─── Year-end — the Formular 14 business/tax projection ──────────

type TransactionWithEffective = Transaction & { amount_effective: number }

function getYearTransactions(db: Database.Database, year: number): TransactionWithEffective[] {
  return db
    .prepare(
      `SELECT t.*, ROUND(t.amount * t.business_use_percent / 100.0, 2) AS amount_effective
       FROM transactions t
       WHERE t.date >= ? AND t.date < ? AND t.deleted_at IS NULL
       ORDER BY t.date ASC, t.id ASC`
    )
    .all(`${year}-01-01`, `${year + 1}-01-01`) as TransactionWithEffective[]
}

function getActiveAssets(db: Database.Database): Asset[] {
  return db
    .prepare('SELECT * FROM assets WHERE deleted_at IS NULL ORDER BY purchase_date ASC, id ASC')
    .all() as Asset[]
}

export type YearEndManualInputs = {
  bankBalance: number
  /** null means "use the computed open-receivables fallback for this year". */
  receivablesEnd: number | null
  supplierPayables: number
  previousReceivablesEnd: number
  previousSupplierPayables: number
}

export type YearEndFigures = {
  incomeTotal: number
  deductibleExpensesGross: number
  deductibleExpensesEffective: number
  privateShareExpenses: number
  privateDepositsExplicit: number
  privateDepositsImplicit: number
  privateWithdrawals: number
  privateNetMovement: number
  depreciationTotal: number
  /** The book value assets sold this year left with: written off in the sale year, so the
   * profit reflects proceeds minus what the asset was still worth, not the gross proceeds. */
  disposedAssetsBookValue: number
  activeAssetsBookValue: number
  receivablesEnd: number
  supplierPayables: number
  bankBalance: number
  previousReceivablesEnd: number
  previousSupplierPayables: number
  netWorth: number
  supplierPayablesDiff: number
  formularUmsatz: number
  formularBruttogewinn: number
  formularGeschaeftsausgabenBrutto: number
  formularGeschaeftsunkosten: number
  formularGewinn: number
}

/**
 * The single formula behind the Formular 14 profit figure — ported verbatim from
 * `YearEndPage.vue`'s computed chain (which `exports.ts`'s PDF independently reimplemented and
 * had already drifted from: its `privateDepositsImplicit` was missing the `is_deductible === 1`
 * filter the UI applies, so a business expense paid privately from a NON-deductible category
 * — e.g. the built-in "Steuern" category — would silently inflate the exported PDF's private
 * contributions figure without showing up in the app. Fixed here, in the one shared place, rather
 * than in either copy alone).
 */
export function computeYearEndFigures(
  db: Database.Database,
  year: number,
  manual: YearEndManualInputs
): YearEndFigures {
  const transactions = getYearTransactions(db, year)
  const assets = getActiveAssets(db)

  const depreciationRows = assets
    .filter((asset) => {
      const purchaseYear = Number(asset.purchase_date.slice(0, 4))
      return purchaseYear <= year && (asset.status === 'active' || asset.status === 'sold')
    })
    .map((asset) => ({ asset, depreciation: calculateDepreciation(asset, year) }))

  const incomeTotal = round2(
    transactions.filter((tx) => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0)
  )
  const deductibleExpensesGross = round2(
    transactions
      .filter((tx) => tx.type === 'expense' && tx.is_deductible === 1)
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
  const deductibleExpensesEffective = round2(
    transactions
      .filter((tx) => tx.type === 'expense' && tx.is_deductible === 1)
      .reduce((sum, tx) => sum + tx.amount_effective, 0)
  )
  const privateShareExpenses = round2(deductibleExpensesGross - deductibleExpensesEffective)

  const privateDepositsExplicit = round2(
    transactions
      .filter((tx) => tx.type === 'private_einlage')
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
  const privateDepositsImplicit = round2(
    transactions
      .filter(
        (tx) =>
          (tx.type === 'expense' || tx.type === 'capital_expenditure') &&
          tx.account_type === 'private' &&
          tx.is_deductible === 1
      )
      .reduce((sum, tx) => sum + tx.amount_effective, 0)
  )
  const privateWithdrawals = round2(
    transactions
      .filter((tx) => tx.type === 'private_entnahme')
      .reduce((sum, tx) => sum + tx.amount, 0)
  )
  const privateNetMovement = round2(
    privateDepositsExplicit + privateDepositsImplicit - privateWithdrawals
  )

  const depreciationTotal = round2(
    depreciationRows.reduce((sum, row) => sum + row.depreciation.thisYear, 0)
  )
  const disposedAssetsBookValue = round2(
    depreciationRows
      .filter(({ asset }) => asset.status === 'sold' && asset.sold_at?.slice(0, 4) === String(year))
      .reduce((sum, row) => sum + row.depreciation.bookValue, 0)
  )
  // Assets on the books at the end of `year`, not today: a sale in a later year must not change
  // this year's net worth.
  const activeAssetsBookValue = assetsBookValueAtYearEnd(assets, year)

  const computedReceivablesRow = db
    .prepare(
      `SELECT ROUND(COALESCE(SUM(total), 0), 2) AS total FROM invoices
       WHERE status = 'sent' AND date <= ? AND deleted_at IS NULL`
    )
    .get(`${year}-12-31`) as { total?: number } | undefined
  const computedReceivables = computedReceivablesRow?.total ?? 0

  const receivablesEnd = manual.receivablesEnd ?? computedReceivables
  const supplierPayables = manual.supplierPayables
  const bankBalance = manual.bankBalance

  const netWorth = round2(bankBalance + receivablesEnd - supplierPayables + activeAssetsBookValue)
  const supplierPayablesDiff = round2(supplierPayables - manual.previousSupplierPayables)
  const formularUmsatz = round2(incomeTotal + receivablesEnd - manual.previousReceivablesEnd)
  const formularBruttogewinn = formularUmsatz
  const formularGeschaeftsausgabenBrutto = round2(
    deductibleExpensesGross + depreciationTotal + disposedAssetsBookValue + supplierPayablesDiff
  )
  const formularGeschaeftsunkosten = round2(formularGeschaeftsausgabenBrutto - privateShareExpenses)
  const formularGewinn = round2(formularBruttogewinn - formularGeschaeftsunkosten)

  return {
    incomeTotal,
    deductibleExpensesGross,
    deductibleExpensesEffective,
    privateShareExpenses,
    privateDepositsExplicit,
    privateDepositsImplicit,
    privateWithdrawals,
    privateNetMovement,
    depreciationTotal,
    disposedAssetsBookValue,
    activeAssetsBookValue,
    receivablesEnd,
    supplierPayables,
    bankBalance,
    previousReceivablesEnd: manual.previousReceivablesEnd,
    previousSupplierPayables: manual.previousSupplierPayables,
    netWorth,
    supplierPayablesDiff,
    formularUmsatz,
    formularBruttogewinn,
    formularGeschaeftsausgabenBrutto,
    formularGeschaeftsunkosten,
    formularGewinn
  }
}

function readManualInputs(db: Database.Database, year: number): YearEndManualInputs {
  const current = db
    .prepare(
      'SELECT bank_balance, receivables_end, supplier_payables FROM year_end_snapshots WHERE year = ?'
    )
    .get(year) as
    | { bank_balance: number; receivables_end: number | null; supplier_payables: number }
    | undefined
  const previous = db
    .prepare('SELECT receivables_end, supplier_payables FROM year_end_snapshots WHERE year = ?')
    .get(year - 1) as { receivables_end: number | null; supplier_payables: number } | undefined

  return {
    bankBalance: current?.bank_balance ?? 0,
    receivablesEnd: current?.receivables_end ?? null,
    supplierPayables: current?.supplier_payables ?? 0,
    previousReceivablesEnd: previous?.receivables_end ?? 0,
    previousSupplierPayables: previous?.supplier_payables ?? 0
  }
}

function toReportLines(figures: YearEndFigures): YearEndReportLine[] {
  return [
    { id: 'umsatz', label: 'Umsatz', amountCents: toCents(figures.formularUmsatz) },
    {
      id: 'geschaeftsausgaben-brutto',
      label: 'Geschäftsausgaben brutto',
      amountCents: toCents(figures.formularGeschaeftsausgabenBrutto)
    },
    {
      id: 'abschreibungen',
      label: 'Abschreibungen',
      amountCents: toCents(figures.depreciationTotal)
    },
    {
      id: 'restbuchwert-abgang',
      label: 'Restbuchwert verkaufter Anlagen',
      amountCents: toCents(figures.disposedAssetsBookValue)
    },
    {
      id: 'privatanteil-abzug',
      label: 'Privatanteil-Abzug',
      amountCents: toCents(figures.privateShareExpenses)
    },
    {
      id: 'geschaeftsunkosten',
      label: 'Geschäftsunkosten',
      amountCents: toCents(figures.formularGeschaeftsunkosten)
    },
    { id: 'gewinn', label: 'Gewinn (Formular 14)', amountCents: toCents(figures.formularGewinn) },
    {
      id: 'lieferantenverbindlichkeiten-diff',
      label: 'Lieferantenverbindlichkeiten, Differenz',
      amountCents: toCents(figures.supplierPayablesDiff)
    },
    {
      id: 'private-net',
      label: 'Privatkonto, Netto-Bewegung',
      amountCents: toCents(figures.privateNetMovement)
    },
    { id: 'net-worth', label: 'Vermögenslage', amountCents: toCents(figures.netWorth) }
  ]
}

type YearEndReportRow = {
  year: number
  revision: number
  payload_json: string
  created_at: string
  superseded_at: string | null
}

function getActiveYearEndReportRow(
  db: Database.Database,
  year: number
): YearEndReportRow | undefined {
  return db
    .prepare('SELECT * FROM year_end_reports WHERE year = ? AND superseded_at IS NULL')
    .get(year) as YearEndReportRow | undefined
}

function buildLiveYearEndReport(
  db: Database.Database,
  year: number,
  revision: number,
  fakConfig: FakConfig
): YearEndReport {
  const manual = readManualInputs(db, year)
  const figures = computeYearEndFigures(db, year, manual)
  const previousSnapshotRow = db
    .prepare('SELECT 1 FROM year_end_snapshots WHERE year = ?')
    .get(year - 1)
  const previousSentInvoiceRow = db
    .prepare(
      "SELECT 1 FROM invoices WHERE status = 'sent' AND date < ? AND deleted_at IS NULL LIMIT 1"
    )
    .get(`${year}-01-01`)
  const warnings: string[] = []
  if (!previousSnapshotRow && !previousSentInvoiceRow) {
    warnings.push(
      `Kein Vorjahres-Snapshot für ${year - 1} vorhanden — Umsatz/Vermögenslage basieren auf 0.`
    )
  }

  const yearStart = `${year}-01-01`
  const yearEnd = `${year}-12-31`
  // Personal AHV/IV/EO contributions booked as a business expense lower the profit; the
  // Ausgleichskasse adds them back before applying its scale (Merkblatt 2.02, Ziffer 9).
  const bookedAhvRow = db
    .prepare(
      `SELECT ROUND(COALESCE(SUM(amount), 0), 2) AS total FROM transactions
       WHERE type = 'expense' AND is_deductible = 1 AND category_name = ?
         AND date BETWEEN ? AND ? AND deleted_at IS NULL`
    )
    .get(AHV_CATEGORY_NAME, yearStart, yearEnd) as { total: number }
  const ahvAssessedIncome = round2(figures.formularGewinn + bookedAhvRow.total)

  const nonDeductibleAhvRow = db
    .prepare(
      `SELECT COUNT(*) AS count FROM transactions
       WHERE type = 'expense' AND is_deductible = 0 AND category_name LIKE '%AHV%'
         AND date BETWEEN ? AND ? AND deleted_at IS NULL`
    )
    .get(yearStart, yearEnd) as { count: number }
  if (nonDeductibleAhvRow.count > 0) {
    warnings.push(
      `${nonDeductibleAhvRow.count} Buchung${nonDeductibleAhvRow.count === 1 ? '' : 'en'} in einer nicht abzugsfähigen AHV-Kategorie. ` +
        `Prüfe sie: persönliche AHV/IV/EO-Beiträge sind Geschäftsaufwand und gehören zu «${AHV_CATEGORY_NAME}», Steuern bleiben unter «Steuern».`
    )
  }

  return {
    year,
    schemaVersion: 1,
    sourceRevision: revision,
    incomeCents: toCents(figures.incomeTotal),
    expenseCents: toCents(figures.deductibleExpensesGross),
    privateCents: toCents(figures.privateNetMovement),
    assetCents: toCents(figures.depreciationTotal),
    formCents: toCents(figures.formularGewinn),
    rows: toReportLines(figures),
    bankBalanceCents: toCents(figures.bankBalance),
    receivablesEndCents: toCents(figures.receivablesEnd),
    supplierPayablesCents: toCents(figures.supplierPayables),
    secondaryEstimates: {
      ahv: estimateAhvSelfEmployed(year, ahvAssessedIncome),
      fak: estimateFakThurgau(year, ahvAssessedIncome, fakConfig)
    },
    warnings,
    finalisedAt: null
  }
}

/**
 * Returns the frozen payload if the year is currently finalised, otherwise a live projection from
 * current data (`finalisedAt: null`, `sourceRevision: 0`). Never mutates anything.
 */
export function buildYearEndReport(
  db: Database.Database,
  year: number,
  fakConfig: FakConfig
): YearEndReport {
  const active = getActiveYearEndReportRow(db, year)
  if (active) {
    return JSON.parse(active.payload_json) as YearEndReport
  }
  return buildLiveYearEndReport(db, year, 0, fakConfig)
}

/**
 * Freezes the current live projection as a new immutable, versioned payload. Any previously
 * active report for the year is marked superseded (never deleted), so re-finalising after a
 * reopen keeps the prior payload archived and reachable, not silently overwritten.
 */
export function finalizeYearEndReport(
  db: Database.Database,
  year: number,
  fakConfig: FakConfig
): YearEndReport {
  return db.transaction((): YearEndReport => {
    const active = getActiveYearEndReportRow(db, year)
    if (active) {
      db.prepare(
        'UPDATE year_end_reports SET superseded_at = CURRENT_TIMESTAMP WHERE year = ? AND superseded_at IS NULL'
      ).run(year)
    }
    const maxRevisionRow = db
      .prepare(
        'SELECT COALESCE(MAX(revision), 0) as maxRevision FROM year_end_reports WHERE year = ?'
      )
      .get(year) as { maxRevision: number }
    const revision = maxRevisionRow.maxRevision + 1

    const live = buildLiveYearEndReport(db, year, revision, fakConfig)
    const finalised: YearEndReport = { ...live, finalisedAt: new Date().toISOString() }

    db.prepare('INSERT INTO year_end_reports (year, revision, payload_json) VALUES (?, ?, ?)').run(
      year,
      revision,
      JSON.stringify(finalised)
    )

    return finalised
  })()
}

/** Reopens the year: marks the active report superseded without creating a new revision. The
 * archived payload remains queryable (it is never deleted), matching "keep the previous payload
 * as an archived version." */
export function unfinalizeYearEndReport(db: Database.Database, year: number): void {
  db.prepare(
    'UPDATE year_end_reports SET superseded_at = CURRENT_TIMESTAMP WHERE year = ? AND superseded_at IS NULL'
  ).run(year)
}

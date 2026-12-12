import { BrowserWindow, ipcMain } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import * as XLSX from 'xlsx'
import { getDB } from '../db'
import { getAccountingFolder, getProjectsStore } from '../stores'
import type { Asset, Customer, Invoice, InvoiceItem, Transaction } from '../../shared/types'
import { round2, parseYear, formatCurrency, formatCurrencyWhole } from '../lib/formatters'
import { calculateDepreciation, isOnBooksAtYearEnd } from '../../shared/depreciation'
import type { AssetDepreciation } from '../../shared/depreciation'
import { getSnapshot, computeReceivables } from '../lib/year-end-utils'
import { assertYear } from '../lib/validation'
import { readFakConfig } from '../lib/fak-config'
import {
  computeYearEndFigures,
  buildYearEndReport,
  toCents,
  type YearEndFigures
} from '../services/reports'

type TransactionWithEffective = Transaction & {
  amount_effective: number
}

type InvoiceWithCustomer = Invoice & {
  customer_name: string
}

type InvoiceItemWithInvoice = InvoiceItem & {
  invoice_number: string
  invoice_date: string
}

function escapeHtml(value: string | number | null | undefined): string {
  const text = value == null ? '' : String(value)
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function renderTable(headers: string[], rows: string[][]): string {
  const headerHtml = headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')

  if (rows.length === 0) {
    return '<p class="empty-row">Keine Daten vorhanden.</p>'
  }

  const bodyHtml = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('')

  return `<table><thead><tr>${headerHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>`
}

function getTransactions(year: number): TransactionWithEffective[] {
  const db = getDB()
  return db
    .prepare(
      `
      SELECT
        t.*,
        ROUND(t.amount * t.business_use_percent / 100.0, 2) AS amount_effective
      FROM transactions t
      WHERE t.date >= ? AND t.date < ?
        AND t.deleted_at IS NULL
      ORDER BY t.date ASC, t.id ASC
    `
    )
    .all(`${year}-01-01`, `${year + 1}-01-01`) as TransactionWithEffective[]
}

function getInvoices(year: number): InvoiceWithCustomer[] {
  const db = getDB()
  return db
    .prepare(
      `
      SELECT
        i.*, c.name AS customer_name
      FROM invoices i
      JOIN customers c ON c.id = i.customer_id
      WHERE i.date >= ? AND i.date < ?
        AND i.deleted_at IS NULL
      ORDER BY i.date ASC, i.number ASC
    `
    )
    .all(`${year}-01-01`, `${year + 1}-01-01`) as InvoiceWithCustomer[]
}

function getInvoiceItems(year: number): InvoiceItemWithInvoice[] {
  const db = getDB()
  return db
    .prepare(
      `
      SELECT
        ii.*,
        i.number AS invoice_number,
        i.date AS invoice_date
      FROM invoice_items ii
      JOIN invoices i ON i.id = ii.invoice_id
      WHERE i.date >= ? AND i.date < ?
        AND i.deleted_at IS NULL
        AND ii.deleted_at IS NULL
      ORDER BY i.number ASC, ii.id ASC
    `
    )
    .all(`${year}-01-01`, `${year + 1}-01-01`) as InvoiceItemWithInvoice[]
}

function getAssets(): Asset[] {
  const db = getDB()
  return db
    .prepare(
      `
      SELECT *
      FROM assets
      WHERE deleted_at IS NULL
      ORDER BY purchase_date ASC, id ASC
    `
    )
    .all() as Asset[]
}

function getCustomers(): Customer[] {
  const db = getDB()
  return db
    .prepare(
      `
      SELECT *
      FROM customers
      WHERE deleted_at IS NULL
      ORDER BY name ASC
    `
    )
    .all() as Customer[]
}

function getTimeEntries(year: number): Array<{
  id: number
  date: string
  project_id: string | null
  minutes: number
  note: string | null
  billed_invoice_id: number | null
  created_at: string
}> {
  const db = getDB()
  return db
    .prepare(
      `
      SELECT id, date, project_id, minutes, note, billed_invoice_id, created_at
      FROM time_entries
      WHERE date >= ? AND date < ?
        AND deleted_at IS NULL
      ORDER BY date ASC, id ASC
    `
    )
    .all(`${year}-01-01`, `${year + 1}-01-01`) as Array<{
    id: number
    date: string
    project_id: string | null
    minutes: number
    note: string | null
    billed_invoice_id: number | null
    created_at: string
  }>
}

async function renderPdfToFile(html: string, outputPath: string): Promise<void> {
  const hiddenWindow = new BrowserWindow({
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: false
    }
  })

  try {
    await hiddenWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)

    const pdf = await hiddenWindow.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0
      }
    })

    writeFileSync(outputPath, pdf)
  } finally {
    hiddenWindow.destroy()
  }
}

function buildYearEndPdfHtml(params: {
  year: number
  transactions: TransactionWithEffective[]
  depreciationRows: Array<{ asset: Asset; depreciation: AssetDepreciation }>
  figures: YearEndFigures
}): string {
  const { year, transactions, depreciationRows, figures } = params
  const {
    incomeTotal,
    deductibleExpensesGross,
    privateShareExpenses: privateShare,
    privateDepositsExplicit,
    privateDepositsImplicit,
    privateWithdrawals,
    privateNetMovement: privateNet,
    depreciationTotal,
    disposedAssetsBookValue,
    activeAssetsBookValue,
    receivablesEnd,
    supplierPayables,
    bankBalance,
    previousReceivablesEnd: previousReceivables,
    previousSupplierPayables,
    netWorth,
    supplierPayablesDiff,
    formularUmsatz,
    formularBruttogewinn,
    formularGeschaeftsunkosten,
    formularGewinn
  } = figures

  const showSupplierBeiblatt = supplierPayables > 0 || previousSupplierPayables > 0

  const transactionRows = transactions.map((tx) => [
    tx.date,
    tx.type,
    tx.category_name ?? '-',
    tx.account_name ?? '-',
    tx.account_type ?? '-',
    formatCurrency(tx.amount),
    formatCurrency(tx.amount_effective),
    tx.description ?? '-',
    tx.file_path ? 'Ja' : 'Nein'
  ])

  const depreciationTableRows = depreciationRows.map((row) => [
    row.asset.name,
    row.asset.purchase_date,
    formatCurrency(row.depreciation.depreciableBase),
    formatCurrency(row.depreciation.annualDepreciation),
    formatCurrency(row.depreciation.priorTotal),
    formatCurrency(row.depreciation.thisYear),
    formatCurrency(row.depreciation.bookValue),
    // The status as of 31.12. of this year: an asset sold in a later year was still active then.
    isOnBooksAtYearEnd(row.asset, year) ? 'active' : row.asset.status
  ])

  return `<!DOCTYPE html>
<html lang="de-CH">
  <head>
    <meta charset="UTF-8" />
    <title>Jahresabschluss ${year}</title>
    <style>
      @page {
        size: A4;
        margin: 16mm;
      }

      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        color: #1f2937;
        font-size: 11px;
        line-height: 1.45;
      }

      h1 {
        font-size: 22px;
        margin: 0 0 4px 0;
      }

      h2 {
        font-size: 16px;
        margin: 0 0 8px 0;
      }

      h3 {
        font-size: 13px;
        margin: 0 0 6px 0;
      }

      p {
        margin: 0;
      }

      .muted {
        color: #6b7280;
      }

      .section {
        break-after: page;
      }

      .section:last-child {
        break-after: auto;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 8px;
      }

      th,
      td {
        border: 1px solid #d1d5db;
        padding: 4px 6px;
        vertical-align: top;
        text-align: left;
      }

      th {
        background: #f3f4f6;
        font-weight: 600;
      }

      .grid {
        display: grid;
        gap: 8px;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        margin-top: 8px;
      }

      .card {
        border: 1px solid #d1d5db;
        border-radius: 6px;
        padding: 8px;
      }

      .card .label {
        font-size: 10px;
        color: #6b7280;
        margin-bottom: 2px;
      }

      .card .value {
        font-size: 14px;
        font-weight: 700;
      }

      .formula {
        margin-top: 8px;
        border: 1px solid #d1d5db;
        border-radius: 6px;
      }

      .formula-row {
        display: flex;
        justify-content: space-between;
        padding: 6px 8px;
        border-bottom: 1px solid #e5e7eb;
      }

      .formula-row:last-child {
        border-bottom: 0;
      }

      .formula-row.total {
        font-weight: 700;
        background: #f9fafb;
      }

      .empty-row {
        color: #6b7280;
        font-style: italic;
        margin-top: 8px;
      }
    </style>
  </head>
  <body>
    <section class="section">
      <h1>Jahresabschluss ${escapeHtml(year)}</h1>
      <p class="muted">Export erstellt am ${escapeHtml(new Date().toLocaleString('de-CH'))}</p>
      <p class="muted">Beilage: Einnahmen-/Ausgabenliste (Detaildaten in Rappen)</p>
      ${renderTable(
        [
          'Datum',
          'Typ',
          'Kategorie',
          'Konto',
          'Konto-Typ',
          'Betrag',
          'Effektiv',
          'Beschreibung',
          'Beleg'
        ],
        transactionRows
      )}
    </section>

    <section class="section">
      <h2>Abschreibungsliste ${escapeHtml(year)}</h2>
      <p class="muted">Beilage fuer Anlagen mit linearem Verlauf.</p>
      ${renderTable(
        ['Anlage', 'Kaufdatum', 'Basis', 'p.a.', 'Bisher', 'Dieses Jahr', 'Buchwert', 'Status'],
        depreciationTableRows
      )}
      <div class="grid">
        <div class="card">
          <div class="label">Total Abschreibung ${escapeHtml(year)}</div>
          <div class="value">${escapeHtml(formatCurrency(depreciationTotal))}</div>
        </div>
      </div>
    </section>

    <section class="section">
      <h2>Privatkonto ${escapeHtml(year)}</h2>
      <p class="muted">Beilage: Privateinlagen und Privatentnahmen.</p>
      <div class="grid">
        <div class="card">
          <div class="label">Privateinlagen explizit</div>
          <div class="value">${escapeHtml(formatCurrency(privateDepositsExplicit))}</div>
        </div>
        <div class="card">
          <div class="label">Privateinlagen implizit</div>
          <div class="value">${escapeHtml(formatCurrency(privateDepositsImplicit))}</div>
        </div>
        <div class="card">
          <div class="label">Privatentnahmen</div>
          <div class="value">${escapeHtml(formatCurrency(privateWithdrawals))}</div>
        </div>
        <div class="card">
          <div class="label">Netto-Bewegung</div>
          <div class="value">${escapeHtml(formatCurrency(privateNet))}</div>
        </div>
      </div>
    </section>

    <section class="section">
      <h2>Vermoegenslage per 31.12.${escapeHtml(year)}</h2>
      <p class="muted">Beilage: Vermoegensnachweis.</p>
      <div class="formula">
        <div class="formula-row"><span>Bankguthaben</span><strong>${escapeHtml(formatCurrency(bankBalance))}</strong></div>
        <div class="formula-row"><span>Kundenguthaben Ende Jahr</span><strong>${escapeHtml(formatCurrency(receivablesEnd))}</strong></div>
        <div class="formula-row"><span>Lieferantenverbindlichkeiten</span><strong>${escapeHtml(formatCurrency(-supplierPayables))}</strong></div>
        <div class="formula-row"><span>Anlagen (Buchwert)</span><strong>${escapeHtml(formatCurrency(activeAssetsBookValue))}</strong></div>
        <div class="formula-row total"><span>Geschaeftsvermoegen netto</span><strong>${escapeHtml(formatCurrency(netWorth))}</strong></div>
      </div>
    </section>

    <section class="section">
      <h2>Formular 14 Sektion B (Referenz)</h2>
      <p class="muted">Nur Referenzwerte, nicht das offizielle Formular.</p>

      <h3>Umsatz (Ziffer 1)</h3>
      <div class="formula">
        <div class="formula-row"><span>1c Einnahmen auf Bankkonto</span><strong>${escapeHtml(formatCurrencyWhole(incomeTotal))}</strong></div>
        <div class="formula-row"><span>+ Kundenguthaben Ende ${escapeHtml(year)}</span><strong>${escapeHtml(formatCurrencyWhole(receivablesEnd))}</strong></div>
        <div class="formula-row"><span>- Kundenguthaben Anfang ${escapeHtml(year)}</span><strong>${escapeHtml(formatCurrencyWhole(previousReceivables))}</strong></div>
        <div class="formula-row total"><span>Umsatz</span><strong>${escapeHtml(formatCurrencyWhole(formularUmsatz))}</strong></div>
      </div>

      <h3 style="margin-top: 14px;">Geschaeftsausgaben (Ziffer 4f)</h3>
      <div class="formula">
        <div class="formula-row"><span>Laufende Ausgaben brutto</span><strong>${escapeHtml(formatCurrencyWhole(deductibleExpensesGross))}</strong></div>
        <div class="formula-row"><span>+ Abschreibungen</span><strong>${escapeHtml(formatCurrencyWhole(depreciationTotal))}</strong></div>
        ${disposedAssetsBookValue !== 0 ? `<div class="formula-row"><span>+ Restbuchwert verkaufter Anlagen</span><strong>${escapeHtml(formatCurrencyWhole(disposedAssetsBookValue))}</strong></div>` : ''}
        <div class="formula-row"><span>+/- Lieferantenverbindlichkeiten Differenz</span><strong>${escapeHtml(formatCurrencyWhole(supplierPayablesDiff))}</strong></div>
        <div class="formula-row"><span>davon Privatanteile (Abzug)</span><strong>${escapeHtml(formatCurrencyWhole(privateShare))}</strong></div>
        <div class="formula-row total"><span>Geschaeftsunkosten</span><strong>${escapeHtml(formatCurrencyWhole(formularGeschaeftsunkosten))}</strong></div>
      </div>

      <h3 style="margin-top: 14px;">Gewinn (Ziffer 5)</h3>
      <div class="formula">
        <div class="formula-row"><span>Bruttogewinn (Ziffer 3)</span><strong>${escapeHtml(formatCurrencyWhole(formularBruttogewinn))}</strong></div>
        <div class="formula-row"><span>- Geschaeftsunkosten</span><strong>${escapeHtml(formatCurrencyWhole(formularGeschaeftsunkosten))}</strong></div>
        <div class="formula-row total"><span>Gewinn</span><strong>${escapeHtml(formatCurrencyWhole(formularGewinn))}</strong></div>
      </div>
    </section>

    ${
      showSupplierBeiblatt
        ? `<section class="section">
      <h2>Beiblatt Lieferantenverbindlichkeiten</h2>
      <p class="muted">Nur sichtbar, wenn Ende ${escapeHtml(year)} oder Ende ${escapeHtml(
        year - 1
      )} ein Wert vorhanden ist.</p>
      <div class="formula">
        <div class="formula-row"><span>Ende ${escapeHtml(year)}</span><strong>${escapeHtml(
          formatCurrencyWhole(supplierPayables)
        )}</strong></div>
        <div class="formula-row"><span>Ende ${escapeHtml(year - 1)}</span><strong>${escapeHtml(
          formatCurrencyWhole(previousSupplierPayables)
        )}</strong></div>
        <div class="formula-row total"><span>Differenz</span><strong>${escapeHtml(
          formatCurrencyWhole(supplierPayablesDiff)
        )}</strong></div>
      </div>
      <p style="margin-top: 10px;">
        In Ziffer 4f enthalten: Korrektur Lieferantenverbindlichkeiten Ende ${escapeHtml(
          year
        )} / Ende ${escapeHtml(year - 1)}.
      </p>
    </section>`
        : ''
    }
  </body>
</html>`
}

/**
 * Pure comparison, extracted so it is testable without Electron/DB/BrowserWindow plumbing (see
 * tests/main/export-frozen-check.test.ts). `null` (not `[]`) means "nothing to check" — an
 * unfinalised year has no frozen payload to compare against, which is a different case from "we
 * checked and found no mismatches".
 */
export function detectFrozenMismatches(
  figures: Pick<
    YearEndFigures,
    | 'incomeTotal'
    | 'deductibleExpensesGross'
    | 'privateNetMovement'
    | 'depreciationTotal'
    | 'formularGewinn'
  >,
  report: {
    finalisedAt: string | null
    incomeCents: number
    expenseCents: number
    privateCents: number
    assetCents: number
    formCents: number
  }
): string[] | null {
  if (report.finalisedAt === null) return null

  const mismatches: string[] = []
  const check = (label: string, live: number, frozen: number): void => {
    if (toCents(live) !== frozen)
      mismatches.push(`${label}: live ${live} vs. eingefroren ${frozen / 100}`)
  }
  check('Einnahmen', figures.incomeTotal, report.incomeCents)
  check('Ausgaben', figures.deductibleExpensesGross, report.expenseCents)
  check('Privatbewegung', figures.privateNetMovement, report.privateCents)
  check('Abschreibungen', figures.depreciationTotal, report.assetCents)
  check('Gewinn', figures.formularGewinn, report.formCents)
  return mismatches
}

/**
 * `computeYearEndFigures` is called fresh here rather than reading the frozen `year_end_reports`
 * payload directly — the PDF needs far more per-row detail (transaction list, per-asset
 * depreciation breakdown, the explicit/implicit private-movement split) than the frozen
 * `YearEndReport` contract carries. For a finalised year, period guards (assertYearOpen in
 * expenses.ts/invoices.ts/invoice-items.ts/assets.ts) should make that live recomputation exactly
 * reproduce the frozen headline totals, since none of the underlying rows can have changed since
 * finalisation. This asserts that invariant rather than trusting it silently — the one way it
 * could still legitimately differ is if the calculation code itself (e.g. a future depreciation
 * fix) changed after this year was finalised, which is exactly the "frozen output stays stable"
 * case the export must not silently violate.
 */
function assertMatchesFrozenReport(figures: YearEndFigures, year: number): void {
  const db = getDB()
  const report = buildYearEndReport(db, year, readFakConfig())
  const mismatches = detectFrozenMismatches(figures, report)

  if (mismatches && mismatches.length > 0) {
    throw new Error(
      `Export abgebrochen: Die aktuell berechneten Zahlen fuer ${year} weichen vom eingefrorenen ` +
        `Jahresabschluss ab (${mismatches.join('; ')}). Das darf fuer ein finalisiertes Jahr nicht ` +
        `vorkommen — bitte vor dem Export pruefen, statt widerspruechliche Werte zu exportieren.`
    )
  }
}

export function registerExportHandlers(): void {
  ipcMain.handle('exports:yearEndPdf', async (_event, year: number) => {
    assertYear(year)
    const accountingFolder = getAccountingFolder()
    if (!accountingFolder) {
      throw new Error('No accounting folder configured')
    }

    const transactions = getTransactions(year)
    const assets = getAssets()
    const snapshotCurrent = getSnapshot(year)
    const snapshotPrevious = getSnapshot(year - 1)
    const computedReceivables = computeReceivables(year)

    const depreciationRows = assets
      .filter((asset) => {
        const purchaseYear = parseYear(asset.purchase_date)
        return purchaseYear <= year && (asset.status === 'active' || asset.status === 'sold')
      })
      .map((asset) => ({
        asset,
        depreciation: calculateDepreciation(asset, year)
      }))

    const figures = computeYearEndFigures(getDB(), year, {
      bankBalance: snapshotCurrent?.bank_balance ?? 0,
      receivablesEnd: snapshotCurrent?.receivables_end ?? computedReceivables,
      supplierPayables: snapshotCurrent?.supplier_payables ?? 0,
      previousReceivablesEnd: snapshotPrevious?.receivables_end ?? 0,
      previousSupplierPayables: snapshotPrevious?.supplier_payables ?? 0
    })

    assertMatchesFrozenReport(figures, year)

    const html = buildYearEndPdfHtml({
      year,
      transactions,
      depreciationRows,
      figures
    })

    const yearDir = path.join(accountingFolder, String(year))
    mkdirSync(yearDir, { recursive: true })

    const fileName = `Jahresabschluss_${year}.pdf`
    const absolutePath = path.join(yearDir, fileName)
    const relativePath = path.posix.join(String(year), fileName)

    await renderPdfToFile(html, absolutePath)

    return {
      file_path: relativePath
    }
  })

  ipcMain.handle('exports:excel', (_event, year: number) => {
    assertYear(year)
    const accountingFolder = getAccountingFolder()
    if (!accountingFolder) {
      throw new Error('No accounting folder configured')
    }

    const transactions = getTransactions(year)
    const invoices = getInvoices(year)
    const invoiceItems = getInvoiceItems(year)
    const assets = getAssets()
    const customers = getCustomers()

    const workbook = XLSX.utils.book_new()

    const transactionSheetRows = transactions.map((tx) => ({
      id: tx.id,
      date: tx.date,
      type: tx.type,
      amount: tx.amount,
      amount_effective: tx.amount_effective,
      business_use_percent: tx.business_use_percent,
      category_name: tx.category_name,
      is_deductible: tx.is_deductible,
      account_name: tx.account_name,
      account_type: tx.account_type,
      description: tx.description,
      notes: tx.notes,
      file_path: tx.file_path,
      invoice_id: tx.invoice_id,
      project_id: tx.project_id,
      created_at: tx.created_at
    }))

    const invoiceSheetRows = invoices.map((invoice) => ({
      id: invoice.id,
      number: invoice.number,
      customer_id: invoice.customer_id,
      customer_name: invoice.customer_name,
      date: invoice.date,
      due_date: invoice.due_date,
      status: invoice.status,
      total: invoice.total,
      currency: invoice.currency,
      project_id: invoice.project_id,
      notes: invoice.notes,
      pdf_path: invoice.pdf_path,
      created_at: invoice.created_at
    }))

    const invoiceItemSheetRows = invoiceItems.map((item) => ({
      id: item.id,
      invoice_id: item.invoice_id,
      invoice_number: item.invoice_number,
      invoice_date: item.invoice_date,
      description: item.description,
      quantity: item.quantity,
      unit: item.unit,
      unit_price: item.unit_price,
      line_total: round2(item.quantity * item.unit_price),
      created_at: item.created_at
    }))

    const assetSheetRows = assets.map((asset) => {
      const depreciation = calculateDepreciation(asset, year)
      return {
        id: asset.id,
        name: asset.name,
        purchase_date: asset.purchase_date,
        purchase_price: asset.purchase_price,
        useful_life_years: asset.useful_life_years,
        business_use_percent: asset.business_use_percent,
        status: asset.status,
        sold_at: asset.sold_at,
        sale_price: asset.sale_price,
        description: asset.description,
        depreciable_base: depreciation.depreciableBase,
        annual_depreciation: depreciation.annualDepreciation,
        depreciation_this_year: depreciation.thisYear,
        book_value: depreciation.bookValue,
        created_at: asset.created_at
      }
    })

    const customerSheetRows = customers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      street: customer.street,
      street_number: customer.street_number,
      zip: customer.zip,
      city: customer.city,
      country: customer.country,
      notes: customer.notes,
      is_active: customer.is_active,
      created_at: customer.created_at
    }))

    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(transactionSheetRows),
      'Transaktionen'
    )
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(invoiceSheetRows), 'Rechnungen')
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(invoiceItemSheetRows),
      'Rechnungspositionen'
    )
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(assetSheetRows), 'Assets')
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(customerSheetRows), 'Kunden')

    const stamp = new Date().toISOString().slice(0, 10)
    const fileName = `Export_${stamp}.xlsx`
    const yearDir = path.join(accountingFolder, String(year))
    mkdirSync(yearDir, { recursive: true })

    const absolutePath = path.join(yearDir, fileName)
    const relativePath = path.posix.join(String(year), fileName)

    XLSX.writeFile(workbook, absolutePath)

    return {
      file_path: relativePath
    }
  })

  ipcMain.handle('exports:timeTrackingCsv', (_event, year: number) => {
    assertYear(year)
    const accountingFolder = getAccountingFolder()
    if (!accountingFolder) {
      throw new Error('No accounting folder configured')
    }

    const rows = getTimeEntries(year)
    const projects = getProjectsStore().store.projects
    const projectById = new Map(projects.map((project) => [project.id, project]))

    const header = [
      'id',
      'date',
      'project_id',
      'project_name',
      'hourly_rate',
      'minutes',
      'hours_rounded_15m',
      'amount_rounded_15m',
      'note',
      'billed_invoice_id',
      'created_at'
    ]

    const lines = [header.join(',')]

    for (const row of rows) {
      const project = row.project_id ? projectById.get(row.project_id) : undefined
      const hourlyRate =
        typeof project?.hourly_rate === 'number' && Number.isFinite(project.hourly_rate)
          ? project.hourly_rate
          : 0
      const hoursRounded = Math.ceil(row.minutes / 15) / 4
      const amountRounded = hoursRounded * hourlyRate

      const cells = [
        String(row.id),
        row.date,
        row.project_id ?? '',
        project?.name ?? '',
        String(hourlyRate),
        String(row.minutes),
        String(hoursRounded),
        String(amountRounded),
        row.note ?? '',
        row.billed_invoice_id == null ? '' : String(row.billed_invoice_id),
        row.created_at
      ]

      const escaped = cells.map((cell) => {
        const text = String(cell)
        if (!text.includes(',') && !text.includes('"') && !text.includes('\n')) {
          return text
        }
        return `"${text.replaceAll('"', '""')}"`
      })

      lines.push(escaped.join(','))
    }

    const stamp = new Date().toISOString().slice(0, 10)
    const fileName = `Zeiterfassung_${year}_${stamp}.csv`
    const yearDir = path.join(accountingFolder, String(year))
    mkdirSync(yearDir, { recursive: true })

    const absolutePath = path.join(yearDir, fileName)
    const relativePath = path.posix.join(String(year), fileName)
    writeFileSync(absolutePath, `${lines.join('\n')}\n`, 'utf-8')

    return {
      file_path: relativePath
    }
  })
}

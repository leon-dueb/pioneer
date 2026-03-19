import { ipcMain } from 'electron'
import { getDB } from '../db'
import type { YearEndSnapshot } from '../../shared/types'

type YearEndUpsertInput = Partial<
  Pick<YearEndSnapshot, 'bank_balance' | 'receivables_end' | 'supplier_payables' | 'notes'>
>

function getSnapshot(year: number): YearEndSnapshot | null {
  const db = getDB()
  const row = db.prepare('SELECT * FROM year_end_snapshots WHERE year = ?').get(year) as
    | YearEndSnapshot
    | undefined
  return row ?? null
}

function computeReceivables(year: number): number {
  const db = getDB()
  const cutoff = `${year}-12-31`

  const row = db
    .prepare(
      `
      SELECT ROUND(COALESCE(SUM(total), 0), 2) AS total
      FROM invoices
      WHERE status = 'sent'
        AND date <= ?
        AND deleted_at IS NULL
    `
    )
    .get(cutoff) as { total?: number } | undefined

  return row?.total ?? 0
}

function ensureNotFinalized(year: number): void {
  const snapshot = getSnapshot(year)
  if (snapshot?.finalized_at) {
    throw new Error(`Jahresabschluss ${year} ist finalisiert und schreibgeschuetzt.`)
  }
}

export function registerYearEndHandlers(): void {
  ipcMain.handle('yearEnd:get', (_event, year: number) => {
    return getSnapshot(year)
  })

  ipcMain.handle('yearEnd:upsert', (_event, year: number, data: YearEndUpsertInput) => {
    const db = getDB()
    ensureNotFinalized(year)

    const existing = getSnapshot(year)
    const computedReceivables = computeReceivables(year)

    const bankBalance = data.bank_balance ?? existing?.bank_balance ?? 0
    const receivablesEnd =
      data.receivables_end ?? existing?.receivables_end ?? computedReceivables
    const supplierPayables = data.supplier_payables ?? existing?.supplier_payables ?? 0
    const notes = data.notes ?? existing?.notes ?? null

    db.prepare(
      `
      INSERT INTO year_end_snapshots (
        year,
        bank_balance,
        receivables_end,
        supplier_payables,
        finalized_at,
        notes
      )
      VALUES (
        @year,
        @bank_balance,
        @receivables_end,
        @supplier_payables,
        NULL,
        @notes
      )
      ON CONFLICT(year) DO UPDATE SET
        bank_balance = excluded.bank_balance,
        receivables_end = excluded.receivables_end,
        supplier_payables = excluded.supplier_payables,
        notes = excluded.notes
    `
    ).run({
      year,
      bank_balance: bankBalance,
      receivables_end: receivablesEnd,
      supplier_payables: supplierPayables,
      notes
    })

    return getSnapshot(year)
  })

  ipcMain.handle('yearEnd:finalize', (_event, year: number) => {
    const db = getDB()

    const existing = getSnapshot(year)
    const computedReceivables = computeReceivables(year)

    const bankBalance = existing?.bank_balance ?? 0
    const receivablesEnd = existing?.receivables_end ?? computedReceivables
    const supplierPayables = existing?.supplier_payables ?? 0

    if (bankBalance === null || receivablesEnd === null || supplierPayables === null) {
      throw new Error('Bitte alle Pflichtfelder im Jahresabschluss ausfuellen.')
    }

    db.prepare(
      `
      INSERT INTO year_end_snapshots (
        year,
        bank_balance,
        receivables_end,
        supplier_payables,
        finalized_at,
        notes
      )
      VALUES (
        @year,
        @bank_balance,
        @receivables_end,
        @supplier_payables,
        CURRENT_TIMESTAMP,
        @notes
      )
      ON CONFLICT(year) DO UPDATE SET
        bank_balance = excluded.bank_balance,
        receivables_end = excluded.receivables_end,
        supplier_payables = excluded.supplier_payables,
        finalized_at = CURRENT_TIMESTAMP,
        notes = excluded.notes
    `
    ).run({
      year,
      bank_balance: bankBalance,
      receivables_end: receivablesEnd,
      supplier_payables: supplierPayables,
      notes: existing?.notes ?? null
    })

    return getSnapshot(year)
  })

  ipcMain.handle('yearEnd:unfinalize', (_event, year: number) => {
    const db = getDB()

    db.prepare(
      `
      UPDATE year_end_snapshots
      SET finalized_at = NULL
      WHERE year = ?
    `
    ).run(year)

    return getSnapshot(year)
  })
}

import { ipcMain } from 'electron'
import { getDB } from '../db'
import type { YearEndSnapshot } from '../../shared/types'
import { getSnapshot, computeReceivables } from '../lib/year-end-utils'
import { assertYear } from '../lib/validation'
import { getSettingsStore } from '../stores'
import type { FakConfig } from '../lib/ahv-rates'
import {
  buildOverviewReport,
  buildYearEndReport,
  finalizeYearEndReport,
  unfinalizeYearEndReport
} from '../services/reports'

/** Reads with explicit fallbacks — electron-store does not deep-merge `defaults` into a settings
 * file that predates these keys, so a pre-existing `app` object could otherwise read back
 * `undefined` instead of the documented default. Reading the whole typed `app` object (rather than
 * a dotted-path `.get()`) keeps this a plain, correctly-typed object access. */
function readFakConfig(): FakConfig {
  const app = getSettingsStore().store.app
  return {
    enabled: app.fak_enabled ?? false,
    ratePercent: app.fak_rate_percent ?? null
  }
}

type YearEndUpsertInput = Partial<
  Pick<YearEndSnapshot, 'bank_balance' | 'receivables_end' | 'supplier_payables' | 'notes'>
>

function ensureNotFinalized(year: number): void {
  const snapshot = getSnapshot(year)
  if (snapshot?.finalized_at) {
    throw new Error(`Jahresabschluss ${year} ist finalisiert und schreibgeschuetzt.`)
  }
}

export function registerYearEndHandlers(): void {
  ipcMain.handle('reports:overview', (_event, year: number) => {
    assertYear(year)
    return buildOverviewReport(getDB(), year)
  })

  ipcMain.handle('reports:yearEnd', (_event, year: number) => {
    assertYear(year)
    return buildYearEndReport(getDB(), year, readFakConfig())
  })

  ipcMain.handle('yearEnd:get', (_event, year: number) => {
    assertYear(year)
    return getSnapshot(year)
  })

  ipcMain.handle('yearEnd:upsert', (_event, year: number, data: YearEndUpsertInput) => {
    assertYear(year)
    const db = getDB()
    ensureNotFinalized(year)

    const existing = getSnapshot(year)
    const computedReceivables = computeReceivables(year)

    const bankBalance = data.bank_balance ?? existing?.bank_balance ?? 0
    const receivablesEnd = data.receivables_end ?? existing?.receivables_end ?? computedReceivables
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
    assertYear(year)
    const db = getDB()

    const existing = getSnapshot(year)

    if (!existing || existing.bank_balance == null || existing.supplier_payables == null) {
      throw new Error(
        'Bitte Bankguthaben und Lieferantenverbindlichkeiten vor der Finalisierung eintragen.'
      )
    }

    const computedReceivables = computeReceivables(year)
    const bankBalance = existing.bank_balance
    const receivablesEnd = existing.receivables_end ?? computedReceivables
    const supplierPayables = existing.supplier_payables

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

    // Freeze the shared, versioned report payload (Task 7) alongside the legacy snapshot flow
    // the UI still reads, so isYearClosed()/trash's period guards see this year as closed from
    // now on, and the frozen figures survive later edits without being silently recomputed.
    finalizeYearEndReport(db, year, readFakConfig())

    return getSnapshot(year)
  })

  ipcMain.handle('yearEnd:unfinalize', (_event, year: number) => {
    assertYear(year)
    const db = getDB()

    db.prepare(
      `
      UPDATE year_end_snapshots
      SET finalized_at = NULL
      WHERE year = ?
    `
    ).run(year)

    unfinalizeYearEndReport(db, year)

    return getSnapshot(year)
  })
}

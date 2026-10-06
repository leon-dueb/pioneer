import { ipcMain } from 'electron'
import { getDB } from '../db'
import { assertPositiveAmount, assertYear } from '../lib/validation'
import { getProjectsStore, getAccountingFolder } from '../stores'
import { createTrashService } from '../services/trash'
import type {
  InvoiceTemplateItemInput,
  TimeEntry,
  TimeEntryCreateInput,
  TimeEntryUpdateInput
} from '../../shared/types'

type TimeEntryRow = TimeEntry

type DraftFromTimeTrackingResult = {
  project_id: string
  totalMinutes: number
  totalAmount: number
  sourceEntryIds: number[]
  items: InvoiceTemplateItemInput[]
}

function getTimeEntryOrThrow(id: number): TimeEntryRow {
  const db = getDB()
  const row = db
    .prepare('SELECT * FROM time_entries WHERE id = ? AND deleted_at IS NULL')
    .get(id) as TimeEntryRow | undefined

  if (!row) {
    throw new Error('Zeiteintrag nicht gefunden')
  }

  return row
}

function assertValidMinutes(minutes: number): void {
  if (!Number.isInteger(minutes) || minutes <= 0) {
    throw new Error(`Minuten müssen eine positive Ganzzahl sein, erhalten: ${minutes}`)
  }
}

/** 2026-08-03 → 03.08.2026, the way the date reads on a Swiss invoice. */
function swissDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return day && month && year ? `${day}.${month}.${year}` : isoDate
}

function roundHoursToQuarter(minutes: number): number {
  return Math.ceil(minutes / 15) / 4
}

function getProjectRate(projectId: string): number {
  const projects = getProjectsStore().store.projects
  const project = projects.find((entry) => entry.id === projectId && !entry.is_archived)
  if (!project) {
    throw new Error('Projekt nicht gefunden oder archiviert')
  }

  const rate = project.hourly_rate
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    throw new Error('Projekt hat keinen gültigen Stundensatz')
  }

  return rate
}

export function registerTimeTrackingHandlers(): void {
  ipcMain.handle('timeTracking:list', (_event, year: number) => {
    assertYear(year)
    const db = getDB()

    return db
      .prepare(
        `
        SELECT *
        FROM time_entries
        WHERE date >= ? AND date < ?
          AND deleted_at IS NULL
        ORDER BY date DESC, id DESC
      `
      )
      .all(`${year}-01-01`, `${year + 1}-01-01`) as TimeEntryRow[]
  })

  ipcMain.handle('timeTracking:create', (_event, data: TimeEntryCreateInput) => {
    assertValidMinutes(data.minutes)

    const db = getDB()
    const stmt = db.prepare(`
      INSERT INTO time_entries (date, project_id, minutes, note, billed_invoice_id)
      VALUES (@date, @project_id, @minutes, @note, NULL)
    `)

    const result = stmt.run({
      date: data.date,
      project_id: data.project_id,
      minutes: data.minutes,
      note: data.note ?? null
    })

    return db
      .prepare('SELECT * FROM time_entries WHERE id = ?')
      .get(result.lastInsertRowid) as TimeEntryRow
  })

  ipcMain.handle('timeTracking:get', (_event, id: number) => {
    const db = getDB()
    return db.prepare('SELECT * FROM time_entries WHERE id = ? AND deleted_at IS NULL').get(id) as
      | TimeEntryRow
      | undefined
  })

  ipcMain.handle('timeTracking:update', (_event, id: number, data: TimeEntryUpdateInput) => {
    const mutableFields = new Set(['date', 'project_id', 'minutes', 'note', 'billed_invoice_id'])

    if (data.minutes !== undefined) {
      assertValidMinutes(data.minutes)
    }

    const keys = Object.keys(data).filter((key) => mutableFields.has(key))
    const db = getDB()

    if (keys.length === 0) {
      return getTimeEntryOrThrow(id)
    }

    const safeData = Object.fromEntries(
      keys.map((key) => [key, (data as Record<string, unknown>)[key]])
    )
    const stmt = db.prepare(`
      UPDATE time_entries
      SET ${keys.map((key) => `${key} = @${key}`).join(', ')}
      WHERE id = @id
    `)

    stmt.run({ ...safeData, id })
    return getTimeEntryOrThrow(id)
  })

  ipcMain.handle('timeTracking:softDelete', (_event, id: number) => {
    const folder = getAccountingFolder()
    if (!folder) throw new Error('No accounting folder configured')
    return createTrashService({ db: getDB(), folder }).deleteTimeEntry(id)
  })

  ipcMain.handle('timeTracking:buildInvoiceDraft', (_event, entryIds: number[]) => {
    if (!Array.isArray(entryIds) || entryIds.length === 0) {
      throw new Error('Keine Zeiteinträge ausgewählt')
    }

    const uniqueIds = Array.from(
      new Set(entryIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))
    )
    if (uniqueIds.length === 0) {
      throw new Error('Keine gültigen Zeiteintrag-IDs übergeben')
    }

    const rows = uniqueIds.map((id) => getTimeEntryOrThrow(id))

    const projectIds = Array.from(
      new Set(rows.map((row) => row.project_id).filter((value): value is string => !!value))
    )
    if (projectIds.length !== 1) {
      throw new Error('Bitte nur Zeiteinträge aus genau einem Projekt auswählen')
    }

    const projectId = projectIds[0]
    const rate = getProjectRate(projectId)

    for (const row of rows) {
      if (row.billed_invoice_id) {
        throw new Error(`Zeiteintrag ${row.id} wurde bereits verrechnet`)
      }
      assertPositiveAmount(row.minutes)
    }

    let totalMinutes = 0
    let totalAmount = 0

    const items: InvoiceTemplateItemInput[] = rows.map((row) => {
      const quantity = roundHoursToQuarter(row.minutes)
      const lineAmount = quantity * rate
      totalMinutes += row.minutes
      totalAmount += lineAmount

      const notePart = row.note?.trim() ? `: ${row.note.trim()}` : ''
      return {
        description: `Zeiterfassung ${swissDate(row.date)}${notePart}`,
        quantity,
        unit: 'h',
        unit_price: rate
      }
    })

    const result: DraftFromTimeTrackingResult = {
      project_id: projectId,
      totalMinutes,
      totalAmount,
      sourceEntryIds: rows.map((row) => row.id),
      items
    }

    return result
  })

  ipcMain.handle('timeTracking:markBilled', (_event, entryIds: number[], invoiceId: number) => {
    if (!Array.isArray(entryIds) || entryIds.length === 0) {
      return
    }

    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      throw new Error('Ungültige Rechnungs-ID')
    }

    const db = getDB()
    const markTx = db.transaction(() => {
      for (const rawId of entryIds) {
        const id = Number(rawId)
        if (!Number.isInteger(id) || id <= 0) {
          continue
        }

        const entry = getTimeEntryOrThrow(id)
        if (entry.billed_invoice_id) {
          throw new Error(`Zeiteintrag ${entry.id} wurde bereits verrechnet`)
        }

        db.prepare('UPDATE time_entries SET billed_invoice_id = ? WHERE id = ?').run(invoiceId, id)
      }
    })

    markTx()
  })
}

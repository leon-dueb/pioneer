import { getDB } from '../db'
import type { YearEndSnapshot } from '../../shared/types'

export function getSnapshot(year: number): YearEndSnapshot | null {
  const db = getDB()
  const row = db.prepare('SELECT * FROM year_end_snapshots WHERE year = ?').get(year) as
    | YearEndSnapshot
    | undefined
  return row ?? null
}

export function computeReceivables(year: number): number {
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

import type Database from 'better-sqlite3'

/** A year is closed once it has an active (non-superseded) finalised year-end report. Shared by
 * every mutation service so "closed" means exactly one thing everywhere: the trash service
 * (Task 6), expense/invoice payment commands, and invoice-item edits. */
export function isYearClosed(db: Database.Database, year: number): boolean {
  return !!db
    .prepare('SELECT 1 FROM year_end_reports WHERE year = ? AND superseded_at IS NULL')
    .get(year)
}

/** Throws a user-facing German error if `year` is closed. Callers pass every year a mutation
 * would affect — for example both the document-date year and the payment-date year of a
 * backdated payment — since a write can touch two different years at once. */
export function assertYearOpen(db: Database.Database, year: number): void {
  if (isYearClosed(db, year)) {
    throw new Error(`Das Jahr ${year} ist abgeschlossen; zuerst wieder eröffnen`)
  }
}

export function yearOf(dateString: string): number {
  return Number(dateString.slice(0, 4))
}

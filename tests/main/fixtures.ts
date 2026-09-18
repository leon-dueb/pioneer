import Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export type SyntheticBooks = {
  db: Database.Database
  dbPath: string
  folder: string
  company: {
    name: string
    city: string
    country: string
  }
}

/**
 * Opens an isolated synthetic SQLite database and guarantees that it is closed
 * and removed. Task 1 extends this helper with migration fixtures.
 */
export async function withBooks<T>(run: (books: SyntheticBooks) => T | Promise<T>): Promise<T> {
  const folder = mkdtempSync(join(tmpdir(), 'pioneer-test-books-'))
  const dbPath = join(folder, 'accounting.db')
  const db = new Database(dbPath)
  db.pragma('foreign_keys = ON')

  try {
    return await run({
      db,
      dbPath,
      folder,
      company: { name: 'Pioneer Testbetrieb', city: 'Frauenfeld', country: 'CH' }
    })
  } finally {
    db.close()
    rmSync(folder, { recursive: true, force: true })
  }
}

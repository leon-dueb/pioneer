import Database from 'better-sqlite3'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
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

/**
 * Seeds one customer and one imported invoice whose stored PDF is exactly `bytes` on disk, for
 * proving imported PDF bytes are served unchanged. Requires the DB to already be migrated to
 * schema 9 (invoices.source/content_revision) and a `folder` from `withBooks`.
 */
export function seedImportedPdf(db: Database.Database, folder: string, bytes: Buffer): number {
  db.prepare("INSERT INTO customers (id, name) VALUES (901, 'Imported Kunde')").run()
  const relativePath = '2026/INV/IMPORTED-1.pdf'
  const absolutePath = join(folder, ...relativePath.split('/'))
  mkdirSync(dirname(absolutePath), { recursive: true })
  writeFileSync(absolutePath, bytes)

  const result = db
    .prepare(
      `INSERT INTO invoices (number, customer_id, date, status, total, currency, source, pdf_path, content_revision)
       VALUES ('IMP-1', 901, '2026-01-01', 'sent', 100, 'CHF', 'imported', ?, 1)`
    )
    .run(relativePath)

  return result.lastInsertRowid as number
}

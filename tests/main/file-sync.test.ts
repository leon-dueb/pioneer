import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'
import { findFileDiscrepancies } from '../../src/main/lib/startup-maintenance'

function putFile(folder: string, relativePath: string): void {
  const absolutePath = join(folder, ...relativePath.split('/'))
  mkdirSync(join(absolutePath, '..'), { recursive: true })
  writeFileSync(absolutePath, 'receipt')
}

function insertExpense(
  db: import('better-sqlite3').Database,
  filePath: string,
  deletedAt: string | null
): void {
  db.prepare(
    `INSERT INTO transactions (date, amount, type, file_path, deleted_at)
     VALUES ('2026-03-01', 50, 'expense', ?, ?)`
  ).run(filePath, deletedAt)
}

test('file-sync: a trashed record keeps its receipt; it is never offered as an orphan', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    putFile(folder, '2026/REC/live.pdf')
    putFile(folder, '2026/REC/trashed.pdf')
    putFile(folder, '2026/REC/stray.pdf')
    insertExpense(db, '2026/REC/live.pdf', null)
    insertExpense(db, '2026/REC/trashed.pdf', '2026-04-01 10:00:00')

    const result = await findFileDiscrepancies(db, folder, ['2026'])

    assert.deepEqual(result.orphanReceipts, ['2026/REC/stray.pdf'])
    assert.deepEqual(result.missingReceipts, [])
  })
})

test('file-sync: a missing file is reported for a live record, not for a trashed one', async () => {
  await withBooks(async ({ db, folder }) => {
    migrateDatabase(db)
    mkdirSync(join(folder, '2026', 'REC'), { recursive: true })
    insertExpense(db, '2026/REC/gone-live.pdf', null)
    insertExpense(db, '2026/REC/gone-trashed.pdf', '2026-04-01 10:00:00')

    const result = await findFileDiscrepancies(db, folder, ['2026'])

    assert.deepEqual(result.missingReceipts, ['2026/REC/gone-live.pdf'])
    assert.deepEqual(result.orphanReceipts, [])
  })
})

import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { test } from './cases'
import { withBooks } from './fixtures'
import { closeDB, getDB, initDB } from '../../src/main/db'

test('storage opens a temporary SQLite database, selects one, and closes it', async () => {
  await withBooks(({ db, dbPath }) => {
    assert.equal(db.prepare('SELECT 1 AS value').get().value, 1)
    assert.equal(existsSync(dbPath), true)
  })
})

test('storage recovers committed WAL data and creates a pre-migration backup manifest', async () => {
  await withBooks(async ({ folder }) => {
    const appDir = join(folder, '.app')
    mkdirSync(appDir, { recursive: true })
    const dbPath = join(appDir, 'accounting.db')
    const child = spawnSync(
      process.execPath,
      [
        '-e',
        `
      const Database = require('better-sqlite3')
      const db = new Database(${JSON.stringify(dbPath)})
      db.pragma('journal_mode = WAL')
      db.exec('CREATE TABLE journal_rows (value TEXT NOT NULL); INSERT INTO journal_rows VALUES (\\'committed before crash\\')')
      process.exit(0)
    `
      ],
      { cwd: process.cwd(), env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }
    )
    assert.equal(child.status, 0, child.stderr.toString())

    await initDB(folder)
    assert.deepEqual(getDB().prepare('SELECT value FROM journal_rows').get(), {
      value: 'committed before crash'
    })
    assert.equal(existsSync(`${dbPath}-wal`), true)
    const manifestPath = join(appDir, 'backups', 'pre-migration-manifest.json')
    assert.equal(existsSync(manifestPath), true)
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    assert.equal(manifest.schemaVersion, 0)
    const backup = new Database(join(appDir, 'backups', manifest.database), { readonly: true })
    try {
      assert.deepEqual(backup.prepare('SELECT value FROM journal_rows').get(), {
        value: 'committed before crash'
      })
    } finally {
      backup.close()
    }
    closeDB()
  })
})

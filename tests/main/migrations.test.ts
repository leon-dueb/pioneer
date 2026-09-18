import assert from 'node:assert/strict'
import { test } from './cases'
import { withBooks } from './fixtures'
import { migrateDatabase } from '../../src/main/migrations'

test('migrations upgrade fresh books and every supported historical version without losing rows', async () => {
  await withBooks(({ db }) => {
    db.exec('CREATE TABLE preserved_rows (id INTEGER PRIMARY KEY, value TEXT NOT NULL)')
    migrateDatabase(db)

    for (const version of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      db.exec('DELETE FROM preserved_rows')
      db.prepare('INSERT INTO preserved_rows (id, value) VALUES (?, ?)').run(version, `v${version}`)
      db.pragma(`user_version = ${version}`)

      migrateDatabase(db)

      assert.equal(db.pragma('user_version', { simple: true }), 8)
      assert.deepEqual(db.prepare('SELECT value FROM preserved_rows WHERE id = ?').get(version), { value: `v${version}` })
      assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
      assert.deepEqual(db.pragma('foreign_key_check'), [])
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'time_entries'").get().n, 1)
    }
  })
})

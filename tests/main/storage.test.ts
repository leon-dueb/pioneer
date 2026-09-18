import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from './cases'
import { withBooks } from './fixtures'

test('storage opens a temporary SQLite database, selects one, and closes it', async () => {
  await withBooks(({ db, dbPath }) => {
    assert.equal(db.prepare('SELECT 1 AS value').get().value, 1)
    assert.equal(existsSync(dbPath), true)
  })
})

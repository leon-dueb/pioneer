import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from './cases'

function electronPath(root: string): string {
  if (process.platform === 'win32')
    return join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
  if (process.platform === 'darwin') {
    return join(
      root,
      'node_modules',
      'electron',
      'dist',
      'Electron.app',
      'Contents',
      'MacOS',
      'Electron'
    )
  }
  return join(root, 'node_modules', 'electron', 'dist', 'electron')
}

test('dev audit fixture is created by the installed Electron runtime', () => {
  const root = process.cwd()
  const profileRoot = mkdtempSync(join(tmpdir(), 'pioneer-dev-audit-test-'))
  const booksFolder = join(profileRoot, 'books')
  const databasePath = join(booksFolder, '.app', 'accounting.db')

  try {
    const result = spawnSync(electronPath(root), [join(root, 'scripts', 'dev-audit-fixture.cjs')], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        PIONEER_DEV_BOOKS_DIR: booksFolder
      }
    })

    assert.equal(result.error, undefined)
    assert.equal(result.status, 0, result.stderr || result.stdout)
    assert.equal(existsSync(databasePath), true)

    const db = new Database(databasePath, { readonly: true })
    try {
      assert.equal(db.pragma('user_version', { simple: true }), 8)
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM transactions').get().count, 1)
    } finally {
      db.close()
    }
  } finally {
    rmSync(profileRoot, { recursive: true, force: true })
  }
})

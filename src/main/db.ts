import Database from 'better-sqlite3'
import path from 'node:path'
import { copyFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { LATEST_SCHEMA_VERSION, migrateDatabase } from './migrations'

let db: Database.Database | null = null

type BackupManifest = { schemaVersion: number; database: string; matchingFiles: string[] }

async function createPreMigrationBackup(
  connection: Database.Database,
  accountingFolder: string,
  currentVersion: number
): Promise<void> {
  if (currentVersion >= LATEST_SCHEMA_VERSION) return

  const appDir = path.join(accountingFolder, '.app')
  const backupsDir = path.join(appDir, 'backups')
  mkdirSync(backupsDir, { recursive: true })
  const snapshotName = `pre_migration_v${currentVersion}_${Date.now()}`
  const snapshotDir = path.join(backupsDir, snapshotName)
  mkdirSync(snapshotDir)
  const backupName = 'accounting.db'
  await connection.backup(path.join(snapshotDir, backupName))

  const matchingFiles = ['settings.json', 'categories.json', 'projects.json']
    .map((name) => path.join(appDir, name))
    .filter(existsSync)
  const historyDir = path.join(appDir, 'history')
  if (existsSync(historyDir)) matchingFiles.push(historyDir)
  for (const source of matchingFiles) {
    const destination = path.join(snapshotDir, path.basename(source))
    if (source.endsWith('.json')) copyFileSync(source, destination)
    else cpSync(source, destination, { recursive: true })
  }
  const manifest: BackupManifest = {
    schemaVersion: currentVersion,
    database: path.join(snapshotName, backupName),
    matchingFiles: matchingFiles.map((file) => path.join(snapshotName, path.basename(file)))
  }
  writeFileSync(
    path.join(backupsDir, 'pre-migration-manifest.json'),
    JSON.stringify(manifest, null, 2)
  )
}

/** Opens, safely backs up before an upgrade, then migrates the accounting database. */
export async function initDB(accountingFolder: string): Promise<void> {
  if (db) closeDB()
  const appDir = path.join(accountingFolder, '.app')
  mkdirSync(appDir, { recursive: true })
  const dbPath = path.join(appDir, 'accounting.db')
  let connection: Database.Database | null = null
  try {
    // WAL and SHM are persistent recovery state: SQLite must open them, never this code deletes them.
    connection = new Database(dbPath)
    connection.pragma('foreign_keys = ON')
    connection.pragma('journal_mode = WAL')
    const currentVersion = connection.pragma('user_version', { simple: true }) as number
    await createPreMigrationBackup(connection, accountingFolder, currentVersion)
    migrateDatabase(connection)
    db = connection
  } catch (error) {
    connection?.close()
    throw new Error(
      `Die Buchhaltungsdaten konnten sicher nicht geöffnet werden; keine Dateien wurden ersetzt. ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

export function getDB(): Database.Database {
  if (!db) throw new Error('Database not initialized. Call initDB() first.')
  return db
}

export function closeDB(): void {
  if (!db) return
  db.close()
  db = null
}

export { LATEST_SCHEMA_VERSION }

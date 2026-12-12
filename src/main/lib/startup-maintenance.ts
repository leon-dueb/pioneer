import { BrowserWindow, dialog } from 'electron'
import type Database from 'better-sqlite3'
import { existsSync, mkdirSync, readdirSync, rmSync, unlinkSync } from 'node:fs'
import { access, readdir } from 'node:fs/promises'
import path from 'node:path'
import { getDB } from '../db'
import { getSettingsStore } from '../stores'
import { assertSafeRelativePath } from './path-safety'

type BackupCandidate = {
  fileName: string
  absolutePath: string
  date: Date
  monthKey: string
}

function toPosixRelative(...parts: string[]): string {
  return path.posix.join(...parts)
}

function parseBackupDate(fileName: string): Date | null {
  const match = fileName.match(/^(\d{4})-(\d{2})-(\d{2})(?:_(\d+))?_accounting\.db$/)
  if (!match) {
    return null
  }

  const year = Number.parseInt(match[1], 10)
  const month = Number.parseInt(match[2], 10)
  const day = Number.parseInt(match[3], 10)
  const timestamp = match[4] ? Number.parseInt(match[4], 10) : null
  const date = Number.isFinite(timestamp)
    ? new Date(timestamp as number)
    : new Date(Date.UTC(year, month - 1, day))

  if (Number.isNaN(date.getTime())) {
    return null
  }

  return date
}

function collectBackupCandidates(backupsDir: string): BackupCandidate[] {
  if (!existsSync(backupsDir)) {
    return []
  }

  return readdirSync(backupsDir)
    .map((fileName) => {
      const date = parseBackupDate(fileName)
      if (!date) {
        return null
      }

      return {
        fileName,
        absolutePath: path.join(backupsDir, fileName),
        date,
        monthKey: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
      }
    })
    .filter((entry): entry is BackupCandidate => entry !== null)
}

function applyBackupRetention(backupsDir: string): void {
  const candidates = collectBackupCandidates(backupsDir).sort(
    (a, b) => b.date.getTime() - a.date.getTime()
  )

  if (candidates.length === 0) {
    return
  }

  const keep = new Set<string>()

  // Keep latest 30 daily backups.
  for (const candidate of candidates.slice(0, 30)) {
    keep.add(candidate.fileName)
  }

  // Keep 12 monthly backups, picking the oldest file inside each month bucket.
  const perMonthOldest = new Map<string, BackupCandidate>()
  for (const candidate of candidates) {
    const existing = perMonthOldest.get(candidate.monthKey)
    if (!existing || candidate.date.getTime() < existing.date.getTime()) {
      perMonthOldest.set(candidate.monthKey, candidate)
    }
  }

  const selectedMonths = Array.from(perMonthOldest.keys())
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 12)
  for (const monthKey of selectedMonths) {
    const monthlyBackup = perMonthOldest.get(monthKey)
    if (monthlyBackup) {
      keep.add(monthlyBackup.fileName)
    }
  }

  for (const candidate of candidates) {
    if (keep.has(candidate.fileName)) {
      continue
    }

    try {
      rmSync(candidate.absolutePath, { force: true })
    } catch (error) {
      console.warn('Failed to delete old backup:', candidate.absolutePath, error)
    }
  }
}

function getDateStamp(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export async function createBackupWithRetention(accountingFolder: string): Promise<string> {
  const db = getDB()
  const appDir = path.join(accountingFolder, '.app')
  const backupsDir = path.join(appDir, 'backups')
  mkdirSync(backupsDir, { recursive: true })

  const fileName = `${getDateStamp()}_${Date.now()}_accounting.db`
  const backupPath = path.join(backupsDir, fileName)

  if (existsSync(backupPath)) {
    rmSync(backupPath, { force: true })
  }

  await db.backup(backupPath)

  // Retention runs async and must never block startup rendering.
  setTimeout(() => {
    try {
      applyBackupRetention(backupsDir)
    } catch (error) {
      console.warn('Backup retention failed:', error)
    }
  }, 0)

  return backupPath
}

function getMaintenanceYears(): string[] {
  try {
    const settings = getSettingsStore()
    const activeYear = settings.get('app.active_year')
    if (typeof activeYear === 'number' && Number.isFinite(activeYear)) {
      return [String(activeYear), String(activeYear - 1)]
    }
  } catch {
    // Fallback below.
  }

  const currentYear = new Date().getFullYear()
  return [String(currentYear), String(currentYear - 1)]
}

async function pathExists(absolutePath: string): Promise<boolean> {
  try {
    await access(absolutePath)
    return true
  } catch {
    return false
  }
}

async function collectFilesFromYearsAsync(
  accountingFolder: string,
  folderAliases: string[],
  scopedYears: Set<string>
): Promise<Set<string>> {
  const linkedFiles = new Set<string>()

  const children = await readdir(accountingFolder, { withFileTypes: true })
  const yearFolders = children.filter(
    (entry) => entry.isDirectory() && /^\d{4}$/.test(entry.name) && scopedYears.has(entry.name)
  )

  for (const yearFolder of yearFolders) {
    for (const alias of folderAliases) {
      const dirPath = path.join(accountingFolder, yearFolder.name, alias)
      if (!(await pathExists(dirPath))) {
        continue
      }

      const files = (await readdir(dirPath, { withFileTypes: true })).filter((entry) =>
        entry.isFile()
      )
      for (const file of files) {
        linkedFiles.add(toPosixRelative(yearFolder.name, alias, file.name))
      }
    }
  }

  return linkedFiles
}

export type FileDiscrepancies = {
  missingReceipts: string[]
  missingInvoices: string[]
  orphanReceipts: string[]
  orphanInvoices: string[]
}

/**
 * Compares the receipt and invoice files on disk with the records that point at them, for the
 * given years. A trashed record still owns its file (it can be restored, and receipts must be
 * kept for 10 years), so only files no record points at count as orphans; a missing file is
 * reported for live records only.
 */
export async function findFileDiscrepancies(
  db: Database.Database,
  accountingFolder: string,
  scopedYears: string[]
): Promise<FileDiscrepancies> {
  const scopedYearSet = new Set(scopedYears)
  const scopedPatterns = scopedYears.map((year) => `${year}/%`)

  const transactionsQuery = `
      SELECT file_path, deleted_at
      FROM transactions
      WHERE file_path IS NOT NULL
        AND file_path != ''
        AND (${scopedPatterns.map(() => 'file_path LIKE ?').join(' OR ')})
    `

  const transactionPaths = db.prepare(transactionsQuery).all(...scopedPatterns) as Array<{
    file_path: string
    deleted_at: string | null
  }>

  const invoicesQuery = `
      SELECT pdf_path, deleted_at
      FROM invoices
      WHERE pdf_path IS NOT NULL
        AND pdf_path != ''
        AND (${scopedPatterns.map(() => 'pdf_path LIKE ?').join(' OR ')})
    `

  const invoicePaths = db.prepare(invoicesQuery).all(...scopedPatterns) as Array<{
    pdf_path: string
    deleted_at: string | null
  }>

  const missingReceipts: string[] = []
  const missingInvoices: string[] = []

  const linkedReceipts = new Set<string>()
  for (const row of transactionPaths) {
    const relativePath = row.file_path.replaceAll('\\\\', '/')
    assertSafeRelativePath(relativePath)
    linkedReceipts.add(relativePath)
    if (row.deleted_at) continue

    const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
    if (!(await pathExists(absolutePath))) {
      missingReceipts.push(relativePath)
    }
  }

  const linkedInvoices = new Set<string>()
  for (const row of invoicePaths) {
    const relativePath = row.pdf_path.replaceAll('\\\\', '/')
    assertSafeRelativePath(relativePath)
    linkedInvoices.add(relativePath)
    if (row.deleted_at) continue

    const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
    if (!(await pathExists(absolutePath))) {
      missingInvoices.push(relativePath)
    }
  }

  const receiptFilesOnDisk = await collectFilesFromYearsAsync(
    accountingFolder,
    ['REC', 'Receipts'],
    scopedYearSet
  )
  const invoiceFilesOnDisk = await collectFilesFromYearsAsync(
    accountingFolder,
    ['INV', 'Invoices'],
    scopedYearSet
  )

  const orphanReceipts = Array.from(receiptFilesOnDisk).filter(
    (entry) => !linkedReceipts.has(entry)
  )
  const orphanInvoices = Array.from(invoiceFilesOnDisk).filter(
    (entry) => !linkedInvoices.has(entry)
  )

  return { missingReceipts, missingInvoices, orphanReceipts, orphanInvoices }
}

export async function runFilesystemSyncCheck(
  accountingFolder: string,
  mainWindow: BrowserWindow
): Promise<void> {
  const { missingReceipts, missingInvoices, orphanReceipts, orphanInvoices } =
    await findFileDiscrepancies(getDB(), accountingFolder, getMaintenanceYears())

  if (
    missingReceipts.length === 0 &&
    missingInvoices.length === 0 &&
    orphanReceipts.length === 0 &&
    orphanInvoices.length === 0
  ) {
    return
  }

  const sections: string[] = []

  if (missingReceipts.length > 0) {
    sections.push(
      `Fehlende Belege (DB -> Datei fehlt):\n${missingReceipts.slice(0, 40).join('\n')}`
    )
  }

  if (missingInvoices.length > 0) {
    sections.push(
      `Fehlende Rechnungs-PDFs (DB -> Datei fehlt):\n${missingInvoices.slice(0, 40).join('\n')}`
    )
  }

  if (orphanReceipts.length > 0) {
    sections.push(
      `Verwaiste Belege (Datei ohne DB-Referenz):\n${orphanReceipts.slice(0, 40).join('\n')}`
    )
  }

  if (orphanInvoices.length > 0) {
    sections.push(
      `Verwaiste Rechnungs-PDFs (Datei ohne DB-Referenz):\n${orphanInvoices.slice(0, 40).join('\n')}`
    )
  }

  const overflowCount =
    Math.max(0, missingReceipts.length - 40) +
    Math.max(0, missingInvoices.length - 40) +
    Math.max(0, orphanReceipts.length - 40) +
    Math.max(0, orphanInvoices.length - 40)

  const detailSuffix =
    overflowCount > 0
      ? `\n\nWeitere ${overflowCount} Einträge wurden aus Platzgründen nicht angezeigt.`
      : ''

  const orphanCount = orphanReceipts.length + orphanInvoices.length
  const hasMissing = missingReceipts.length > 0 || missingInvoices.length > 0

  // For orphan-only cases (files no record points to, trashed records included), offer to delete
  // them, but only on an explicit click.
  if (!hasMissing && orphanCount > 0) {
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      title: 'Verwaiste Dateien gefunden',
      message: `${orphanCount} Datei${orphanCount !== 1 ? 'en' : ''} ohne Datenbankreferenz gefunden.`,
      detail: `${sections.join('\n\n')}${detailSuffix}\n\nDiese Dateien gehören zu keiner Buchung und keiner Rechnung, auch nicht im Papierkorb. Belege musst du 10 Jahre aufbewahren; lösche sie nur, wenn du sicher bist.`,
      // Keeping the files is the default: Enter or Esc never deletes anything.
      buttons: ['Ignorieren', 'Löschen'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })

    if (response === 1) {
      const allOrphans = [...orphanReceipts, ...orphanInvoices]
      let deleted = 0
      let failed = 0
      for (const relativePath of allOrphans) {
        try {
          assertSafeRelativePath(relativePath)
          const absolutePath = path.join(accountingFolder, ...relativePath.split('/'))
          if (existsSync(absolutePath)) {
            unlinkSync(absolutePath)
            deleted++
          }
        } catch (err) {
          failed++
          console.warn('Could not delete orphan file:', relativePath, err)
        }
      }
      const failureDetail =
        failed > 0
          ? `\n\n${failed} Datei${failed !== 1 ? 'en konnten' : ' konnte'} nicht geloescht werden.`
          : ''

      await dialog.showMessageBox(mainWindow, {
        type: failed > 0 ? 'warning' : 'info',
        title: failed > 0 ? 'Bereinigung teilweise abgeschlossen' : 'Bereinigung abgeschlossen',
        message: `${deleted} Datei${deleted !== 1 ? 'en' : ''} wurden geloescht.`,
        detail: `Verwaiste Dateien wurden bereinigt.${failureDetail}`,
        buttons: ['OK'],
        defaultId: 0,
        noLink: true
      })

      console.log(`Startup cleanup: deleted ${deleted} orphan file(s), failed ${failed}.`)
    }
    return
  }

  // For missing files or mixed cases, just report (no auto-repair).
  await dialog.showMessageBox(mainWindow, {
    type: 'error',
    title: 'Dateisystem-Sync-Pruefung',
    message: 'Inkonsistenzen zwischen Datenbank und Dateisystem gefunden.',
    detail: `${sections.join('\n\n')}${detailSuffix}\n\nEs wurde keine automatische Reparatur ausgefuehrt.`,
    buttons: ['OK'],
    defaultId: 0,
    noLink: true
  })
}

/**
 * Discards any invoice PDF generation left mid-flight by a crash or force-quit. A
 * pdf_pending_path pointer means a revision was staged but never confirmed promoted; the
 * staged file may be incomplete, so it is never trusted as current. This only ever clears
 * pending state — the last successfully promoted pdf_path/pdf_revision (if any) is untouched,
 * and the next PDF request simply regenerates from there.
 */
export function reconcilePendingInvoicePdfs(db: Database.Database, accountingFolder: string): void {
  const pending = db
    .prepare(
      'SELECT id, pdf_pending_path FROM invoices WHERE pdf_pending_path IS NOT NULL AND deleted_at IS NULL'
    )
    .all() as Array<{ id: number; pdf_pending_path: string }>

  for (const row of pending) {
    try {
      assertSafeRelativePath(row.pdf_pending_path)
      const absolutePath = path.join(accountingFolder, ...row.pdf_pending_path.split('/'))
      if (existsSync(absolutePath)) {
        unlinkSync(absolutePath)
      }
    } catch (error) {
      console.warn(`Could not remove orphaned pending PDF for invoice ${row.id}:`, error)
    }
    db.prepare(
      'UPDATE invoices SET pdf_pending_path = NULL, pdf_pending_revision = NULL WHERE id = ?'
    ).run(row.id)
  }

  // Best-effort sweep for any staged file left behind without (or no longer matching) a DB
  // pointer, e.g. from a crash between writing the pending file and recording its path.
  const pendingDir = path.join(accountingFolder, '.app', 'pending', 'invoices')
  if (existsSync(pendingDir)) {
    try {
      for (const fileName of readdirSync(pendingDir)) {
        unlinkSync(path.join(pendingDir, fileName))
      }
    } catch (error) {
      console.warn('Could not sweep the pending invoice PDF directory:', error)
    }
  }
}

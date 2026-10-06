import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DeleteResult, RestoreResult, TrashItem, TrashKind } from '../../shared/contracts'
import type { TransactionType } from '../../shared/types'
import { assertPathWithin, assertSafeFilename } from '../lib/path-safety'
import { isYearClosed } from './period-guards'

export type TrashServiceDeps = {
  db: Database.Database
  folder: string
}

type DeletionBatchRow = {
  id: string
  kind: TrashKind
  entity_id: string
  payload_json: string
  created_at: string
  restored_at: string | null
}

export function createTrashService(deps: TrashServiceDeps): {
  list: () => TrashItem[]
  restore: (batchId: string) => RestoreResult
  deleteInvoice: (id: number) => DeleteResult
  deleteTransaction: (id: number) => DeleteResult
  deleteAsset: (id: number) => DeleteResult
  deleteCustomer: (id: number) => DeleteResult
  deleteTimeEntry: (id: number) => DeleteResult
  deleteTemplate: (fileName: string) => DeleteResult
} {
  const { db, folder } = deps

  function recordBatch(kind: TrashKind, entityId: string, payload: unknown): string {
    const batchId = randomUUID()
    db.prepare(
      'INSERT INTO deletion_batches (id, kind, entity_id, payload_json) VALUES (?, ?, ?, ?)'
    ).run(batchId, kind, entityId, JSON.stringify(payload))
    return batchId
  }

  function getBatch(batchId: string): DeletionBatchRow {
    const row = db.prepare('SELECT * FROM deletion_batches WHERE id = ?').get(batchId) as
      | DeletionBatchRow
      | undefined
    if (!row) throw new Error('Papierkorb-Eintrag nicht gefunden')
    return row
  }

  // ─── invoices ──────────────────────────────────────────────────

  function deleteInvoice(id: number): DeleteResult {
    const run = db.transaction((): DeleteResult => {
      const invoice = db
        .prepare('SELECT id, status, date FROM invoices WHERE id = ? AND deleted_at IS NULL')
        .get(id) as { id: number; status: string; date: string } | undefined
      if (!invoice) throw new Error('Rechnung nicht gefunden')
      if (invoice.status === 'paid') {
        throw new Error(
          'Bezahlte Rechnung kann nicht gelöscht werden — zuerst Zahlung rückgängig machen'
        )
      }
      const year = Number(invoice.date.slice(0, 4))
      if (isYearClosed(db, year)) {
        throw new Error(`Das Jahr ${year} ist abgeschlossen`)
      }

      const itemIds = (
        db
          .prepare('SELECT id FROM invoice_items WHERE invoice_id = ? AND deleted_at IS NULL')
          .all(id) as Array<{ id: number }>
      ).map((row) => row.id)
      const timeEntryIds = (
        db
          .prepare('SELECT id FROM time_entries WHERE billed_invoice_id = ? AND deleted_at IS NULL')
          .all(id) as Array<{ id: number }>
      ).map((row) => row.id)

      for (const itemId of itemIds) {
        db.prepare('UPDATE invoice_items SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(
          itemId
        )
      }
      for (const timeEntryId of timeEntryIds) {
        db.prepare('UPDATE time_entries SET billed_invoice_id = NULL WHERE id = ?').run(timeEntryId)
      }
      db.prepare('UPDATE invoices SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(id)

      return { batchId: recordBatch('invoice', String(id), { itemIds, timeEntryIds }) }
    })
    return run()
  }

  function restoreInvoice(batch: DeletionBatchRow): RestoreResult {
    const payload = JSON.parse(batch.payload_json) as {
      itemIds: number[]
      timeEntryIds: number[]
    }
    const invoiceId = Number(batch.entity_id)
    const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId) as
      | { id: number; customer_id: number; date: string; deleted_at: string | null }
      | undefined
    if (!invoice || !invoice.deleted_at) {
      return { restored: false, reason: 'Rechnung ist nicht mehr im Papierkorb' }
    }
    const customer = db
      .prepare('SELECT id FROM customers WHERE id = ? AND deleted_at IS NULL')
      .get(invoice.customer_id)
    if (!customer) {
      return { restored: false, reason: 'Kunde existiert nicht mehr' }
    }
    const year = Number(invoice.date.slice(0, 4))
    if (isYearClosed(db, year)) {
      return { restored: false, reason: `Das Jahr ${year} ist abgeschlossen` }
    }

    db.transaction(() => {
      db.prepare('UPDATE invoices SET deleted_at = NULL WHERE id = ?').run(invoiceId)
      for (const itemId of payload.itemIds) {
        db.prepare(
          'UPDATE invoice_items SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL'
        ).run(itemId)
      }
      for (const timeEntryId of payload.timeEntryIds) {
        const entry = db
          .prepare('SELECT deleted_at, billed_invoice_id FROM time_entries WHERE id = ?')
          .get(timeEntryId) as
          | { deleted_at: string | null; billed_invoice_id: number | null }
          | undefined
        // Only re-link an entry that is still unbilled: one independently deleted, or re-billed
        // onto a different invoice in the meantime, is left exactly as-is — never stolen back.
        if (entry && !entry.deleted_at && entry.billed_invoice_id === null) {
          db.prepare('UPDATE time_entries SET billed_invoice_id = ? WHERE id = ?').run(
            invoiceId,
            timeEntryId
          )
        }
      }
      db.prepare('UPDATE deletion_batches SET restored_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        batch.id
      )
    })()

    return { restored: true }
  }

  // ─── transactions (expense / income / private / capital_expenditure) ────

  function deleteTransaction(id: number): DeleteResult {
    const run = db.transaction((): DeleteResult => {
      const existing = db
        .prepare(
          'SELECT id, type, invoice_id, date FROM transactions WHERE id = ? AND deleted_at IS NULL'
        )
        .get(id) as
        | { id: number; type: string; invoice_id: number | null; date: string }
        | undefined
      if (!existing) throw new Error('Buchung nicht gefunden')

      const year = Number(existing.date.slice(0, 4))
      if (isYearClosed(db, year)) {
        throw new Error(`Das Jahr ${year} ist abgeschlossen`)
      }

      // A capital-expenditure purchase and its asset are one acquisition: deleting the purchase
      // record reverses the acquisition, so its linked asset is trashed in the same batch rather
      // than left as an orphaned "purchased" asset with no surviving purchase transaction.
      let assetId: number | null = null
      if (existing.type === 'capital_expenditure') {
        const asset = db
          .prepare('SELECT id FROM assets WHERE purchase_transaction_id = ? AND deleted_at IS NULL')
          .get(id) as { id: number } | undefined
        if (asset) {
          assetId = asset.id
          db.prepare('UPDATE assets SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(asset.id)
        }
      }

      db.prepare('UPDATE transactions SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(id)

      // Pre-existing behaviour (predates Task 6): deleting a paid invoice's linked income
      // transaction reverts that invoice from paid back to sent once its remaining recorded
      // payments no longer cover the total. Preserved here, not reopened as a bypass for
      // "Zahlung rückgängig machen" — this is the journal deleting a booking, not a status pill.
      if (existing.invoice_id) {
        const remaining = db
          .prepare(
            "SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE invoice_id = ? AND type = 'income' AND deleted_at IS NULL"
          )
          .get(existing.invoice_id) as { total: number }
        const invoice = db
          .prepare('SELECT total, status, deleted_at FROM invoices WHERE id = ?')
          .get(existing.invoice_id) as
          | { total: number; status: string; deleted_at: string | null }
          | undefined
        if (
          invoice &&
          !invoice.deleted_at &&
          invoice.status === 'paid' &&
          remaining.total < invoice.total
        ) {
          db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('sent', existing.invoice_id)
        }
      }

      return { batchId: recordBatch('transaction', String(id), { assetId }) }
    })
    return run()
  }

  function restoreTransaction(batch: DeletionBatchRow): RestoreResult {
    const payload = JSON.parse(batch.payload_json) as { assetId: number | null }
    const txId = Number(batch.entity_id)
    const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId) as
      | {
          id: number
          deleted_at: string | null
          date: string
          invoice_id: number | null
          type: string
        }
      | undefined
    if (!tx || !tx.deleted_at) {
      return { restored: false, reason: 'Buchung ist nicht mehr im Papierkorb' }
    }
    const year = Number(tx.date.slice(0, 4))
    if (isYearClosed(db, year)) {
      return { restored: false, reason: `Das Jahr ${year} ist abgeschlossen` }
    }
    if (tx.invoice_id) {
      const invoice = db
        .prepare('SELECT deleted_at FROM invoices WHERE id = ?')
        .get(tx.invoice_id) as { deleted_at: string | null } | undefined
      if (!invoice || invoice.deleted_at) {
        return { restored: false, reason: 'Verknüpfte Rechnung existiert nicht mehr' }
      }
    }

    db.transaction(() => {
      db.prepare('UPDATE transactions SET deleted_at = NULL WHERE id = ?').run(txId)
      if (payload.assetId) {
        db.prepare(
          'UPDATE assets SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL'
        ).run(payload.assetId)
      }
      // Inverse of the delete-side special case above: restoring the payment can make a
      // reverted invoice paid again once its recorded payments cover the total once more.
      if (tx.invoice_id && tx.type === 'income') {
        const remaining = db
          .prepare(
            "SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE invoice_id = ? AND type = 'income' AND deleted_at IS NULL"
          )
          .get(tx.invoice_id) as { total: number }
        const invoice = db
          .prepare('SELECT total, status FROM invoices WHERE id = ?')
          .get(tx.invoice_id) as { total: number; status: string } | undefined
        if (
          invoice &&
          invoice.status === 'sent' &&
          invoice.total > 0 &&
          remaining.total >= invoice.total
        ) {
          db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run('paid', tx.invoice_id)
        }
      }
      db.prepare('UPDATE deletion_batches SET restored_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        batch.id
      )
    })()

    return { restored: true }
  }

  // ─── assets ────────────────────────────────────────────────────

  function deleteAsset(id: number): DeleteResult {
    const run = db.transaction((): DeleteResult => {
      const asset = db
        .prepare(
          'SELECT id, purchase_transaction_id, purchase_date FROM assets WHERE id = ? AND deleted_at IS NULL'
        )
        .get(id) as
        | { id: number; purchase_transaction_id: number | null; purchase_date: string }
        | undefined
      if (!asset) throw new Error('Anlage nicht gefunden')

      if (asset.purchase_transaction_id) {
        const purchaseStillActive = db
          .prepare('SELECT 1 FROM transactions WHERE id = ? AND deleted_at IS NULL')
          .get(asset.purchase_transaction_id)
        if (purchaseStillActive) {
          throw new Error(
            'Diese Anlage wurde durch eine Kauf-Buchung erfasst — zuerst die Buchung löschen, um die Anschaffung rückgängig zu machen'
          )
        }
      }

      const year = Number(asset.purchase_date.slice(0, 4))
      if (isYearClosed(db, year)) {
        throw new Error(`Das Jahr ${year} ist abgeschlossen`)
      }

      db.prepare('UPDATE assets SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(id)
      return { batchId: recordBatch('asset', String(id), {}) }
    })
    return run()
  }

  function restoreAsset(batch: DeletionBatchRow): RestoreResult {
    const id = Number(batch.entity_id)
    const asset = db
      .prepare('SELECT deleted_at, purchase_date FROM assets WHERE id = ?')
      .get(id) as { deleted_at: string | null; purchase_date: string } | undefined
    if (!asset || !asset.deleted_at) {
      return { restored: false, reason: 'Anlage ist nicht mehr im Papierkorb' }
    }
    const year = Number(asset.purchase_date.slice(0, 4))
    if (isYearClosed(db, year)) {
      return { restored: false, reason: `Das Jahr ${year} ist abgeschlossen` }
    }
    db.transaction(() => {
      db.prepare('UPDATE assets SET deleted_at = NULL WHERE id = ?').run(id)
      db.prepare('UPDATE deletion_batches SET restored_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        batch.id
      )
    })()
    return { restored: true }
  }

  // ─── customers ─────────────────────────────────────────────────

  function deleteCustomer(id: number): DeleteResult {
    const run = db.transaction((): DeleteResult => {
      const existing = db
        .prepare('SELECT id FROM customers WHERE id = ? AND deleted_at IS NULL')
        .get(id)
      if (!existing) throw new Error('Kunde nicht gefunden')
      db.prepare('UPDATE customers SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(id)
      return { batchId: recordBatch('customer', String(id), {}) }
    })
    return run()
  }

  function restoreCustomer(batch: DeletionBatchRow): RestoreResult {
    const id = Number(batch.entity_id)
    const row = db.prepare('SELECT deleted_at FROM customers WHERE id = ?').get(id) as
      | { deleted_at: string | null }
      | undefined
    if (!row || !row.deleted_at) {
      return { restored: false, reason: 'Kunde ist nicht mehr im Papierkorb' }
    }
    db.transaction(() => {
      db.prepare('UPDATE customers SET deleted_at = NULL WHERE id = ?').run(id)
      db.prepare('UPDATE deletion_batches SET restored_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        batch.id
      )
    })()
    return { restored: true }
  }

  // ─── time entries ──────────────────────────────────────────────

  function deleteTimeEntry(id: number): DeleteResult {
    const run = db.transaction((): DeleteResult => {
      const existing = db
        .prepare('SELECT id FROM time_entries WHERE id = ? AND deleted_at IS NULL')
        .get(id)
      if (!existing) throw new Error('Zeiteintrag nicht gefunden')
      db.prepare('UPDATE time_entries SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(id)
      return { batchId: recordBatch('timeEntry', String(id), {}) }
    })
    return run()
  }

  function restoreTimeEntry(batch: DeletionBatchRow): RestoreResult {
    const id = Number(batch.entity_id)
    const row = db.prepare('SELECT deleted_at FROM time_entries WHERE id = ?').get(id) as
      | { deleted_at: string | null }
      | undefined
    if (!row || !row.deleted_at) {
      return { restored: false, reason: 'Zeiteintrag ist nicht mehr im Papierkorb' }
    }
    db.transaction(() => {
      db.prepare('UPDATE time_entries SET deleted_at = NULL WHERE id = ?').run(id)
      db.prepare('UPDATE deletion_batches SET restored_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        batch.id
      )
    })()
    return { restored: true }
  }

  // ─── invoice templates (files, not DB rows) ───────────────────

  function templatesDir(): string {
    const dir = path.join(folder, '.app', 'templates')
    mkdirSync(dir, { recursive: true })
    return dir
  }

  function templatesTrashDir(): string {
    const dir = path.join(folder, '.app', 'trash', 'templates')
    mkdirSync(dir, { recursive: true })
    return dir
  }

  function deleteTemplate(fileName: string): DeleteResult {
    assertSafeFilename(fileName)
    const sourcePath = path.join(templatesDir(), fileName)
    assertPathWithin(folder, sourcePath)
    if (!existsSync(sourcePath)) {
      throw new Error('Vorlage nicht gefunden')
    }

    const batchId = randomUUID()
    const trashPath = path.join(templatesTrashDir(), `${batchId}.json`)
    assertPathWithin(folder, trashPath)

    // Copy the exact original bytes — never JSON.parse/stringify — so a restore is byte-identical.
    writeFileSync(trashPath, readFileSync(sourcePath))
    rmSync(sourcePath, { force: true })

    db.prepare(
      'INSERT INTO deletion_batches (id, kind, entity_id, payload_json) VALUES (?, ?, ?, ?)'
    ).run(batchId, 'template' satisfies TrashKind, fileName, JSON.stringify({ fileName }))

    return { batchId }
  }

  function restoreTemplate(batch: DeletionBatchRow): RestoreResult {
    const payload = JSON.parse(batch.payload_json) as { fileName: string }
    const targetPath = path.join(templatesDir(), payload.fileName)
    assertPathWithin(folder, targetPath)
    if (existsSync(targetPath)) {
      return { restored: false, reason: 'Es existiert bereits eine Vorlage mit diesem Namen' }
    }
    const trashPath = path.join(templatesTrashDir(), `${batch.id}.json`)
    if (!existsSync(trashPath)) {
      return { restored: false, reason: 'Gesicherte Vorlagendatei wurde nicht gefunden' }
    }

    writeFileSync(targetPath, readFileSync(trashPath))
    rmSync(trashPath, { force: true })
    db.prepare('UPDATE deletion_batches SET restored_at = CURRENT_TIMESTAMP WHERE id = ?').run(
      batch.id
    )
    return { restored: true }
  }

  // ─── generic list / restore dispatch ──────────────────────────

  type Description = Pick<TrashItem, 'label' | 'amount' | 'transactionType'>

  function describe(kind: TrashKind, entityId: string): Description {
    const plain = (label: string, amount: number | null = null): Description => ({
      label,
      amount,
      transactionType: null
    })
    switch (kind) {
      case 'invoice': {
        const row = db
          .prepare(
            'SELECT i.number as number, i.total as total, c.name as customer_name FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id WHERE i.id = ?'
          )
          .get(Number(entityId)) as
          | { number: string; total: number | null; customer_name: string | null }
          | undefined
        return row
          ? plain(`${row.number} · ${row.customer_name ?? 'Unbekannter Kunde'}`, row.total)
          : plain(`Rechnung #${entityId}`)
      }
      case 'transaction': {
        const row = db
          .prepare('SELECT description, amount, type FROM transactions WHERE id = ?')
          .get(Number(entityId)) as
          | { description: string | null; amount: number; type: TransactionType }
          | undefined
        return row
          ? { label: row.description || 'Buchung', amount: row.amount, transactionType: row.type }
          : plain(`Buchung #${entityId}`)
      }
      case 'asset': {
        const row = db
          .prepare('SELECT name, purchase_price FROM assets WHERE id = ?')
          .get(Number(entityId)) as { name: string; purchase_price: number } | undefined
        return row ? plain(row.name, row.purchase_price) : plain(`Anlage #${entityId}`)
      }
      case 'customer': {
        const row = db.prepare('SELECT name FROM customers WHERE id = ?').get(Number(entityId)) as
          | { name: string }
          | undefined
        return plain(row?.name ?? `Kunde #${entityId}`)
      }
      case 'timeEntry': {
        const row = db
          .prepare('SELECT date, note FROM time_entries WHERE id = ?')
          .get(Number(entityId)) as { date: string; note: string | null } | undefined
        return plain(
          row ? `${row.date}${row.note ? ' · ' + row.note : ''}` : `Zeiteintrag #${entityId}`
        )
      }
      case 'template':
        return plain(entityId)
    }
  }

  const LEGACY_SOURCES: Array<{ kind: TrashKind; table: string; dateColumn: string }> = [
    { kind: 'invoice', table: 'invoices', dateColumn: 'date' },
    { kind: 'transaction', table: 'transactions', dateColumn: 'date' },
    { kind: 'asset', table: 'assets', dateColumn: 'purchase_date' },
    { kind: 'customer', table: 'customers', dateColumn: 'created_at' },
    { kind: 'timeEntry', table: 'time_entries', dateColumn: 'date' }
  ]

  /** Rows soft-deleted before Task 6's deletion_batches tracking existed (or since, through a
   * write path this service does not own) have no batch payload recording their children. Listed
   * so they are not silently invisible in Papierkorb, but only ever restorable as the bare single
   * row — never reconstructing lost invoice items or time-entry links. */
  function legacyItems(trackedByKind: Map<TrashKind, Set<string>>): TrashItem[] {
    const items: TrashItem[] = []
    for (const source of LEGACY_SOURCES) {
      const rows = db
        .prepare(`SELECT id, deleted_at FROM ${source.table} WHERE deleted_at IS NOT NULL`)
        .all() as Array<{ id: number; deleted_at: string }>
      const tracked = trackedByKind.get(source.kind) ?? new Set<string>()
      for (const row of rows) {
        if (tracked.has(String(row.id))) continue
        items.push({
          batchId: `legacy:${source.kind}:${row.id}`,
          kind: source.kind,
          entityId: String(row.id),
          ...describe(source.kind, String(row.id)),
          deletedAt: row.deleted_at,
          legacy: true
        })
      }
    }
    return items
  }

  function restoreLegacy(batchId: string): RestoreResult {
    const [, kindPart, idPart] = batchId.split(':')
    const id = Number(idPart)
    if (!Number.isFinite(id)) {
      return { restored: false, reason: 'Ungültiger Papierkorb-Eintrag' }
    }

    switch (kindPart as TrashKind) {
      case 'invoice':
        return {
          restored: false,
          reason:
            'Diese ältere Löschung kann nicht automatisch wiederhergestellt werden (verknüpfte Positionen sind nicht bekannt)'
        }
      case 'transaction': {
        const row = db.prepare('SELECT deleted_at FROM transactions WHERE id = ?').get(id) as
          | { deleted_at: string | null }
          | undefined
        if (!row || !row.deleted_at)
          return { restored: false, reason: 'Eintrag ist nicht mehr im Papierkorb' }
        db.prepare('UPDATE transactions SET deleted_at = NULL WHERE id = ?').run(id)
        return { restored: true }
      }
      case 'asset': {
        const row = db.prepare('SELECT deleted_at FROM assets WHERE id = ?').get(id) as
          | { deleted_at: string | null }
          | undefined
        if (!row || !row.deleted_at)
          return { restored: false, reason: 'Eintrag ist nicht mehr im Papierkorb' }
        db.prepare('UPDATE assets SET deleted_at = NULL WHERE id = ?').run(id)
        return { restored: true }
      }
      case 'customer': {
        const row = db.prepare('SELECT deleted_at FROM customers WHERE id = ?').get(id) as
          | { deleted_at: string | null }
          | undefined
        if (!row || !row.deleted_at)
          return { restored: false, reason: 'Eintrag ist nicht mehr im Papierkorb' }
        db.prepare('UPDATE customers SET deleted_at = NULL WHERE id = ?').run(id)
        return { restored: true }
      }
      case 'timeEntry': {
        // Never reconstruct a lost billed_invoice_id link — only the entry's own visibility.
        const row = db.prepare('SELECT deleted_at FROM time_entries WHERE id = ?').get(id) as
          | { deleted_at: string | null }
          | undefined
        if (!row || !row.deleted_at)
          return { restored: false, reason: 'Eintrag ist nicht mehr im Papierkorb' }
        db.prepare('UPDATE time_entries SET deleted_at = NULL WHERE id = ?').run(id)
        return { restored: true }
      }
      default:
        return { restored: false, reason: 'Unbekannter Eintragstyp' }
    }
  }

  function list(): TrashItem[] {
    const batches = db
      .prepare('SELECT * FROM deletion_batches WHERE restored_at IS NULL ORDER BY created_at DESC')
      .all() as DeletionBatchRow[]

    const items: TrashItem[] = batches.map((batch) => ({
      batchId: batch.id,
      kind: batch.kind,
      entityId: batch.entity_id,
      ...describe(batch.kind, batch.entity_id),
      deletedAt: batch.created_at
    }))

    const allBatches = db.prepare('SELECT kind, entity_id FROM deletion_batches').all() as Array<{
      kind: TrashKind
      entity_id: string
    }>
    const trackedByKind = new Map<TrashKind, Set<string>>()
    for (const batch of allBatches) {
      if (!trackedByKind.has(batch.kind)) trackedByKind.set(batch.kind, new Set())
      trackedByKind.get(batch.kind)!.add(batch.entity_id)
    }

    items.push(...legacyItems(trackedByKind))
    return items
  }

  function restore(batchId: string): RestoreResult {
    if (batchId.startsWith('legacy:')) {
      return restoreLegacy(batchId)
    }

    const batch = getBatch(batchId)
    if (batch.restored_at) {
      return { restored: false, reason: 'Bereits wiederhergestellt' }
    }

    switch (batch.kind) {
      case 'invoice':
        return restoreInvoice(batch)
      case 'transaction':
        return restoreTransaction(batch)
      case 'asset':
        return restoreAsset(batch)
      case 'customer':
        return restoreCustomer(batch)
      case 'timeEntry':
        return restoreTimeEntry(batch)
      case 'template':
        return restoreTemplate(batch)
    }
  }

  return {
    list,
    restore,
    deleteInvoice,
    deleteTransaction,
    deleteAsset,
    deleteCustomer,
    deleteTimeEntry,
    deleteTemplate
  }
}

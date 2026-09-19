import { ipcMain } from 'electron'
import path from 'node:path'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync
} from 'node:fs'
import { getAccountingFolder } from '../stores'
import { getDB } from '../db'
import { assertPathWithin, assertSafeFilename } from '../lib/path-safety'
import { createTrashService } from '../services/trash'
import type {
  InvoiceTemplateCreateInput,
  InvoiceTemplateFileV1,
  InvoiceTemplateItemInput,
  InvoiceTemplateListItem
} from '../../shared/types'

function templatesDirOrThrow(): string {
  const accountingFolder = getAccountingFolder()
  if (!accountingFolder) {
    throw new Error('No accounting folder configured')
  }

  const dir = path.join(accountingFolder, '.app', 'templates')
  mkdirSync(dir, { recursive: true })
  assertPathWithin(accountingFolder, dir)
  return dir
}

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9._-]/g, '')
      .replace(/^-+/, '')
      .replace(/-+$/, '') || 'vorlage'
  )
}

function toIsoNow(): string {
  return new Date().toISOString()
}

function optionalInt(value: unknown): number | null {
  if (value == null) return null
  const parsed = Number.parseInt(String(value), 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function normalizeLineItem(input: unknown): InvoiceTemplateItemInput {
  if (!input || typeof input !== 'object') {
    throw new Error('Ungültige Vorlagenposition')
  }

  const row = input as Record<string, unknown>
  const description = typeof row.description === 'string' ? row.description.trim() : ''
  const quantity = Number(row.quantity)
  const unit = row.unit == null ? null : String(row.unit)
  const unitPrice = Number(row.unit_price)

  if (!description) {
    throw new Error('Positionsbeschreibung fehlt')
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Menge muss größer als 0 sein')
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new Error('Einzelpreis ist ungültig')
  }

  return {
    description,
    quantity,
    unit,
    unit_price: unitPrice
  }
}

function migrateTemplateToV1(input: unknown, fileName: string): InvoiceTemplateFileV1 {
  if (!input || typeof input !== 'object') {
    throw new Error('Vorlage ist kein JSON-Objekt')
  }

  const raw = input as Record<string, unknown>
  const schemaVersion = Number(raw.schemaVersion ?? 0)

  if (schemaVersion === 1 && raw.kind === 'invoice-template') {
    const name =
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : path.parse(fileName).name
    const description = raw.description == null ? null : String(raw.description)

    const defaultsRaw = (raw.defaults ?? {}) as Record<string, unknown>
    const paymentTermDays = Number(defaultsRaw.paymentTermDays ?? 30)
    const defaults: InvoiceTemplateFileV1['defaults'] = {
      title: defaultsRaw.title == null ? null : String(defaultsRaw.title),
      notes: defaultsRaw.notes == null ? null : String(defaultsRaw.notes),
      paymentTermDays:
        Number.isFinite(paymentTermDays) && paymentTermDays > 0 ? paymentTermDays : 30,
      currency:
        typeof defaultsRaw.currency === 'string' && defaultsRaw.currency.trim()
          ? defaultsRaw.currency.trim()
          : 'CHF',
      project_id: defaultsRaw.project_id == null ? null : String(defaultsRaw.project_id),
      customer_id: optionalInt(defaultsRaw.customer_id)
    }

    const lineItemsRaw = Array.isArray(raw.lineItems) ? raw.lineItems : []
    const lineItems = lineItemsRaw.map((entry) => normalizeLineItem(entry))

    return {
      schemaVersion: 1,
      kind: 'invoice-template',
      name,
      description,
      defaults,
      lineItems,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : toIsoNow(),
      // A read-only re-parse of an already-current template must not appear edited; only a
      // genuine legacy-format migration (below) or an explicit save sets a fresh updatedAt.
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : toIsoNow()
    }
  }

  // Legacy/simple format migration
  const name =
    typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : path.parse(fileName).name
  const description = raw.description == null ? null : String(raw.description)
  const itemsRaw = Array.isArray(raw.lineItems)
    ? raw.lineItems
    : Array.isArray(raw.items)
      ? raw.items
      : []

  const lineItems = itemsRaw.map((entry) => normalizeLineItem(entry))
  const paymentTermDays = Number(raw.paymentTermDays ?? 30)

  return {
    schemaVersion: 1,
    kind: 'invoice-template',
    name,
    description,
    defaults: {
      title: raw.title == null ? null : String(raw.title),
      notes: raw.notes == null ? null : String(raw.notes),
      paymentTermDays:
        Number.isFinite(paymentTermDays) && paymentTermDays > 0 ? paymentTermDays : 30,
      currency:
        typeof raw.currency === 'string' && raw.currency.trim() ? raw.currency.trim() : 'CHF',
      project_id: raw.project_id == null ? null : String(raw.project_id),
      customer_id: optionalInt(raw.customer_id)
    },
    lineItems,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : toIsoNow(),
    updatedAt: toIsoNow()
  }
}

function readTemplateFromPath(filePath: string): InvoiceTemplateListItem {
  const fileName = path.basename(filePath)
  try {
    const content = readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(content) as unknown
    // Read-only: migrate in memory for the returned value but never rewrite the file here.
    // Schema upgrades only ever land on disk through an explicit save (create/update), so a
    // plain list/get/apply can never silently touch a template nobody asked to change.
    const migrated = migrateTemplateToV1(parsed, fileName)

    return {
      fileName,
      absolutePath: filePath,
      valid: true,
      error: null,
      template: migrated
    }
  } catch (error) {
    return {
      fileName,
      absolutePath: filePath,
      valid: false,
      error: error instanceof Error ? error.message : String(error),
      template: null
    }
  }
}

function listTemplateFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => name.toLowerCase().endsWith('.json'))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => path.join(dir, name))
}

function uniqueTemplateFileName(dir: string, baseName: string): string {
  const safeBase = slugifyName(baseName)
  let candidate = `${safeBase}.json`
  let counter = 2

  while (existsSync(path.join(dir, candidate))) {
    candidate = `${safeBase}-${counter}.json`
    counter += 1
  }

  assertSafeFilename(candidate)
  return candidate
}

export function registerInvoiceTemplateHandlers(): void {
  ipcMain.handle('invoiceTemplates:list', () => {
    const dir = templatesDirOrThrow()
    return listTemplateFiles(dir).map((templatePath) => readTemplateFromPath(templatePath))
  })

  ipcMain.handle('invoiceTemplates:get', (_event, fileName: string) => {
    const dir = templatesDirOrThrow()
    assertSafeFilename(fileName)

    const templatePath = path.join(dir, fileName)
    if (!existsSync(templatePath)) {
      throw new Error('Vorlage nicht gefunden')
    }

    return readTemplateFromPath(templatePath)
  })

  ipcMain.handle('invoiceTemplates:create', (_event, payload: InvoiceTemplateCreateInput) => {
    const dir = templatesDirOrThrow()
    const customerId = optionalInt(payload.defaults.customer_id)
    if (!customerId) {
      throw new Error('Kunde ist für Vorlagen erforderlich')
    }

    const fileName = uniqueTemplateFileName(dir, payload.name)
    const templatePath = path.join(dir, fileName)

    const now = toIsoNow()
    const template: InvoiceTemplateFileV1 = {
      schemaVersion: 1,
      kind: 'invoice-template',
      name: payload.name.trim(),
      description: payload.description ?? null,
      defaults: {
        title: payload.defaults.title ?? null,
        notes: payload.defaults.notes ?? null,
        paymentTermDays:
          Number(payload.defaults.paymentTermDays) > 0
            ? Number(payload.defaults.paymentTermDays)
            : 30,
        currency: payload.defaults.currency || 'CHF',
        project_id: payload.defaults.project_id ?? null,
        customer_id: customerId
      },
      lineItems: (payload.lineItems || []).map((entry) => normalizeLineItem(entry)),
      createdAt: now,
      updatedAt: now
    }

    writeFileSync(templatePath, `${JSON.stringify(template, null, 2)}\n`, 'utf-8')

    return {
      fileName,
      template
    }
  })

  ipcMain.handle(
    'invoiceTemplates:update',
    (_event, fileName: string, payload: InvoiceTemplateCreateInput) => {
      const dir = templatesDirOrThrow()
      const customerId = optionalInt(payload.defaults.customer_id)
      if (!customerId) {
        throw new Error('Kunde ist für Vorlagen erforderlich')
      }
      assertSafeFilename(fileName)

      const existingPath = path.join(dir, fileName)
      if (!existsSync(existingPath)) {
        throw new Error('Vorlage nicht gefunden')
      }

      const existing = readTemplateFromPath(existingPath)
      if (!existing.valid || !existing.template) {
        throw new Error('Ungültige Vorlage kann nicht aktualisiert werden')
      }

      const updated: InvoiceTemplateFileV1 = {
        ...existing.template,
        name: payload.name.trim(),
        description: payload.description ?? null,
        defaults: {
          title: payload.defaults.title ?? null,
          notes: payload.defaults.notes ?? null,
          paymentTermDays:
            Number(payload.defaults.paymentTermDays) > 0
              ? Number(payload.defaults.paymentTermDays)
              : 30,
          currency: payload.defaults.currency || 'CHF',
          project_id: payload.defaults.project_id ?? null,
          customer_id: customerId
        },
        lineItems: (payload.lineItems || []).map((entry) => normalizeLineItem(entry)),
        updatedAt: toIsoNow()
      }

      const desiredName = `${slugifyName(updated.name)}.json`
      assertSafeFilename(desiredName)

      let targetName = fileName
      let targetPath = existingPath

      if (desiredName !== fileName) {
        targetName = uniqueTemplateFileName(dir, updated.name)
        targetPath = path.join(dir, targetName)
        renameSync(existingPath, targetPath)
      }

      writeFileSync(targetPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf-8')

      return {
        fileName: targetName,
        template: updated
      }
    }
  )

  ipcMain.handle('invoiceTemplates:delete', (_event, fileName: string) => {
    const accountingFolder = getAccountingFolder()
    if (!accountingFolder) throw new Error('No accounting folder configured')
    return createTrashService({ db: getDB(), folder: accountingFolder }).deleteTemplate(fileName)
  })

  ipcMain.handle('invoiceTemplates:apply', (_event, fileName: string) => {
    const dir = templatesDirOrThrow()
    assertSafeFilename(fileName)

    const templatePath = path.join(dir, fileName)
    if (!existsSync(templatePath)) {
      throw new Error('Vorlage nicht gefunden')
    }

    const read = readTemplateFromPath(templatePath)
    if (!read.valid || !read.template) {
      throw new Error(read.error || 'Vorlage ist ungültig')
    }

    return {
      fileName,
      ...read.template
    }
  })
}

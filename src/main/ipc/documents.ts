import { dialog, ipcMain, shell } from 'electron'
import { readFileSync, existsSync, copyFileSync } from 'node:fs'
import path from 'node:path'
import { getDB } from '../db'
import { getAccountingFolder, getSettingsStore } from '../stores'
import { createDocumentService } from '../services/documents'
import { copyFileToClipboard } from '../lib/file-clipboard'
import { assertPathWithin, assertSafeRelativePath } from '../lib/path-safety'
import type { PdfResult } from '../../shared/contracts'

function requireAccountingFolder(): string {
  const folder = getAccountingFolder()
  if (!folder) {
    throw new Error('No accounting folder configured')
  }
  return folder
}

function documentService(folder: string): ReturnType<typeof createDocumentService> {
  return createDocumentService({
    db: getDB(),
    folder,
    company: () => getSettingsStore().store.company
  })
}

/** Resolves a document-service relative path to an absolute path, refusing anything outside the accounting folder. */
function resolveAbsolute(folder: string, relativePath: string): string {
  assertSafeRelativePath(relativePath)
  const absolutePath = path.join(folder, ...relativePath.split('/'))
  assertPathWithin(folder, absolutePath)
  return absolutePath
}

async function ensureCurrentPdfAbsolute(
  id: number
): Promise<{ result: PdfResult; absolutePath: string; folder: string }> {
  const folder = requireAccountingFolder()
  const result = await documentService(folder).ensureCurrentPdf(id)
  return { result, absolutePath: resolveAbsolute(folder, result.relativePath), folder }
}

export function registerDocumentHandlers(): void {
  // Every one of these resolves the invoice by ID through ensureCurrentPdf — never a
  // renderer-supplied path — so a stale or edited invoice can't share/open outdated bytes.

  ipcMain.handle('documents:getInvoicePdf', async (_event, id: number): Promise<PdfResult> => {
    const { result, absolutePath } = await ensureCurrentPdfAbsolute(id)
    const base64 = readFileSync(absolutePath).toString('base64')
    return { ...result, dataUrl: `data:application/pdf;base64,${base64}` }
  })

  ipcMain.handle('documents:openInvoicePdf', async (_event, id: number): Promise<void> => {
    const { absolutePath } = await ensureCurrentPdfAbsolute(id)
    const error = await shell.openPath(absolutePath)
    if (error) {
      throw new Error(`Konnte PDF nicht oeffnen: ${error}`)
    }
  })

  ipcMain.handle('documents:revealInvoicePdf', async (_event, id: number): Promise<void> => {
    const { absolutePath } = await ensureCurrentPdfAbsolute(id)
    if (!existsSync(absolutePath)) {
      throw new Error('Invoice PDF file was not found on disk')
    }
    shell.showItemInFolder(absolutePath)
  })

  ipcMain.handle('documents:copyInvoicePdf', async (_event, id: number): Promise<void> => {
    const { absolutePath } = await ensureCurrentPdfAbsolute(id)
    await copyFileToClipboard(absolutePath)
  })

  ipcMain.handle(
    'documents:exportInvoicePdf',
    async (_event, id: number): Promise<{ saved: boolean }> => {
      const { absolutePath } = await ensureCurrentPdfAbsolute(id)
      const suggestedName = path.basename(absolutePath)

      const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'PDF exportieren',
        defaultPath: suggestedName,
        filters: [{ name: 'PDF', extensions: ['pdf'] }]
      })

      if (canceled || !filePath) {
        return { saved: false }
      }

      copyFileSync(absolutePath, filePath)
      return { saved: true }
    }
  )
}

import { ipcMain } from 'electron'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { scanReceiptBase64WithGemini, scanReceiptWithGemini } from '../lib/gemini-ocr'
import { getGeminiApiKey } from '../lib/secure-secrets'
import { getAccountingFolder } from '../stores'
import { assertPathWithin } from '../lib/path-safety'

function resolveReceiptPath(inputPath: string): string {
  if (path.isAbsolute(inputPath)) {
    return inputPath
  }

  const accountingFolder = getAccountingFolder()
  if (!accountingFolder) {
    throw new Error('No accounting folder configured')
  }

  return path.join(accountingFolder, ...inputPath.split('/'))
}

export function registerOCRHandlers(): void {
  ipcMain.handle('ocr:scanReceipt', async (_event, filePath: string) => {
    const apiKey = getGeminiApiKey()
    if (!apiKey) {
      throw new Error('Gemini API key is not configured')
    }

    const resolvedPath = resolveReceiptPath(filePath)

    // For relative paths (stored receipts), enforce containment within accounting folder
    if (!path.isAbsolute(filePath)) {
      const accountingFolder = getAccountingFolder()
      if (accountingFolder) {
        assertPathWithin(accountingFolder, resolvedPath)
      }
    }

    if (!existsSync(resolvedPath)) {
      throw new Error('Receipt file was not found')
    }

    return scanReceiptWithGemini(resolvedPath, apiKey)
  })

  ipcMain.handle('ocr:scanReceiptBuffer', async (_event, payload: { base64: string; mimeType: string }) => {
    const apiKey = getGeminiApiKey()
    if (!apiKey) {
      throw new Error('Gemini API key is not configured')
    }

    return scanReceiptBase64WithGemini(payload.base64, payload.mimeType, apiKey)
  })
}

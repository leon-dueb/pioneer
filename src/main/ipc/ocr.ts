import { ipcMain } from 'electron'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { scanReceiptBase64WithGemini, scanReceiptWithGemini } from '../lib/gemini-ocr'
import { getGeminiApiKey } from '../lib/secure-secrets'
import { getAccountingFolder } from '../stores'
import { assertPathWithin } from '../lib/path-safety'

function resolveReceiptPath(inputPath: string): string {
  const accountingFolder = getAccountingFolder()
  if (!accountingFolder) {
    throw new Error('No accounting folder configured')
  }

  const resolvedPath = path.isAbsolute(inputPath)
    ? inputPath
    : path.join(accountingFolder, ...inputPath.split('/'))

  // OCR path scans must stay within the accounting-folder trust boundary.
  assertPathWithin(accountingFolder, resolvedPath)

  return resolvedPath
}

export function registerOCRHandlers(): void {
  ipcMain.handle(
    'ocr:scanReceipt',
    async (_event, filePath: string, categoryOptions?: string[]) => {
      const apiKey = getGeminiApiKey()
      if (!apiKey) {
        throw new Error('Gemini API key is not configured')
      }

      const resolvedPath = resolveReceiptPath(filePath)

      if (!existsSync(resolvedPath)) {
        throw new Error('Receipt file was not found')
      }

      return scanReceiptWithGemini(resolvedPath, apiKey, categoryOptions || [])
    }
  )

  ipcMain.handle(
    'ocr:scanReceiptBuffer',
    async (_event, payload: { base64: string; mimeType: string; categoryOptions?: string[] }) => {
      const apiKey = getGeminiApiKey()
      if (!apiKey) {
        throw new Error('Gemini API key is not configured')
      }

      return scanReceiptBase64WithGemini(
        payload.base64,
        payload.mimeType,
        apiKey,
        payload.categoryOptions || []
      )
    }
  )
}

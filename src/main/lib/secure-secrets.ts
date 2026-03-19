import { safeStorage } from 'electron'
import { existsSync, readFileSync, unlinkSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { getAccountingFolder } from '../stores'

const GEMINI_KEY_FILE = 'gemini-api-key.bin'

function getSecretsDir(): string {
  const accountingFolder = getAccountingFolder()
  if (!accountingFolder) {
    throw new Error('No accounting folder configured')
  }

  const secretsDir = path.join(accountingFolder, '.app', 'secrets')
  mkdirSync(secretsDir, { recursive: true })
  return secretsDir
}

function getGeminiKeyPath(): string {
  return path.join(getSecretsDir(), GEMINI_KEY_FILE)
}

function assertSafeStorageAvailable(): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Secure storage is not available on this system')
  }
}

export function hasGeminiApiKey(): boolean {
  return existsSync(getGeminiKeyPath())
}

export function setGeminiApiKey(apiKey: string): void {
  assertSafeStorageAvailable()

  const key = apiKey.trim()
  if (!key) {
    throw new Error('Gemini API key must not be empty')
  }

  const encrypted = safeStorage.encryptString(key)
  writeFileSync(getGeminiKeyPath(), encrypted)
}

export function getGeminiApiKey(): string | null {
  if (!hasGeminiApiKey()) {
    return null
  }

  assertSafeStorageAvailable()

  const encrypted = readFileSync(getGeminiKeyPath())
  return safeStorage.decryptString(encrypted)
}

export function deleteGeminiApiKey(): void {
  const keyPath = getGeminiKeyPath()
  if (existsSync(keyPath)) {
    unlinkSync(keyPath)
  }
}

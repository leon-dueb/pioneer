import { ipcMain, dialog, BrowserWindow, app } from 'electron'
import type { OpenDialogOptions } from 'electron'
import { accessSync, constants, existsSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import path from 'node:path'
import {
  getSettingsStore,
  setAccountingFolder,
  resetAccountingFolder,
  getAccountingFolder,
  initStores,
  getCategoriesStore,
  getProjectsStore,
  ensureYearFolders
} from '../stores'
import { closeDB, initDB, getDB } from '../db'
import type { Settings } from '../../shared/types'
import { deleteGeminiApiKey, hasGeminiApiKey, setGeminiApiKey } from '../lib/secure-secrets'
import { testGeminiApiKey } from '../lib/gemini-ocr'
import { withTransientFsRetry } from '../lib/fs-retry'

type SettingsInitStatus =
  | {
      ready: true
      folder: string
    }
  | {
      ready: false
      reason:
        | 'no-folder'
        | 'folder-not-accessible'
        | 'stores-not-initialized'
        | 'settings-unreadable'
      folder: string | null
      message: string
    }

type ResetFolderResult =
  | {
      changed: true
      folder: string
    }
  | {
      changed: false
      canceled: true
    }
  | {
      changed: false
      canceled: false
      error: string
    }

export function registerSettingsHandlers(): void {
  ipcMain.handle('settings:getFolder', () => {
    return getAccountingFolder()
  })

  ipcMain.handle('settings:checkInitialized', (): SettingsInitStatus => {
    const folder = getAccountingFolder()
    if (!folder) {
      return {
        ready: false,
        reason: 'no-folder',
        folder: null,
        message: 'Kein Buchhaltungsordner konfiguriert.'
      }
    }

    try {
      accessSync(folder, constants.R_OK | constants.W_OK)
    } catch {
      return {
        ready: false,
        reason: 'folder-not-accessible',
        folder,
        message: 'Der konfigurierte Buchhaltungsordner ist nicht lesbar oder beschreibbar.'
      }
    }

    let store: ReturnType<typeof getSettingsStore>
    try {
      store = getSettingsStore()
    } catch {
      return {
        ready: false,
        reason: 'stores-not-initialized',
        folder,
        message: 'Einstellungen konnten nicht initialisiert werden.'
      }
    }

    try {
      store.get('app.active_year')
    } catch {
      return {
        ready: false,
        reason: 'settings-unreadable',
        folder,
        message: 'Einstellungen konnten nicht gelesen werden.'
      }
    }

    return {
      ready: true,
      folder
    }
  })

  ipcMain.handle('settings:get', () => {
    return getSettingsStore().store
  })

  ipcMain.handle('settings:setCompany', (_, companyData: Partial<Settings['company']>) => {
    const store = getSettingsStore()
    const current = store.get('company')
    store.set('company', { ...current, ...companyData })
  })

  ipcMain.handle('settings:setAccounts', (_, accounts: Settings['accounts']) => {
    const store = getSettingsStore()
    store.set('accounts', accounts)
  })

  ipcMain.handle('settings:setActiveYear', (_, year: number) => {
    const store = getSettingsStore()
    store.set('app.active_year', year)
    ensureYearFolders(year)
  })

  ipcMain.handle(
    'settings:setFakConfig',
    (_, config: { enabled: boolean; ratePercent: number | null }) => {
      if (
        config.ratePercent !== null &&
        (!Number.isFinite(config.ratePercent) || config.ratePercent < 0 || config.ratePercent > 20)
      ) {
        throw new Error('FAK-Beitragssatz muss zwischen 0 und 20 Prozent liegen.')
      }
      const store = getSettingsStore()
      store.set('app.fak_enabled', config.enabled)
      store.set('app.fak_rate_percent', config.ratePercent)
    }
  )

  ipcMain.handle('settings:getCategories', () => {
    return getCategoriesStore().store.categories
  })

  ipcMain.handle('settings:getActiveCategories', () => {
    const all = getCategoriesStore().store.categories
    return all.filter((c) => !c.is_archived)
  })

  ipcMain.handle('settings:setCategories', (_, categories) => {
    getCategoriesStore().set('categories', categories)
  })

  ipcMain.handle('settings:getProjects', () => {
    return getProjectsStore().store.projects
  })

  ipcMain.handle('settings:getActiveProjects', () => {
    const all = getProjectsStore().store.projects
    return all.filter((p) => !p.is_archived)
  })

  ipcMain.handle('settings:setProjects', (_, projects) => {
    getProjectsStore().set('projects', projects)
  })

  ipcMain.handle('settings:getGeminiKeyStatus', () => {
    return {
      configured: hasGeminiApiKey()
    }
  })

  ipcMain.handle('settings:setGeminiKey', async (_, apiKey: string) => {
    const trimmed = (apiKey || '').trim()
    if (!trimmed) {
      throw new Error('Gemini API key must not be empty')
    }

    await testGeminiApiKey(trimmed)
    setGeminiApiKey(trimmed)

    return {
      configured: true
    }
  })

  ipcMain.handle('settings:testGeminiKey', async (_, apiKey: string | null) => {
    const keyToTest = (apiKey || '').trim()
    if (!keyToTest) {
      throw new Error('No Gemini API key provided for test')
    }

    await testGeminiApiKey(keyToTest)
    return {
      ok: true
    }
  })

  ipcMain.handle('settings:deleteGeminiKey', () => {
    deleteGeminiApiKey()
    return {
      configured: false
    }
  })

  ipcMain.handle('settings:resetFolder', async (event): Promise<ResetFolderResult> => {
    const window = BrowserWindow.fromWebContents(event.sender)

    if (process.platform === 'darwin') {
      app.focus({ steal: true })
    }

    const dialogOptions: OpenDialogOptions = {
      title: 'Buchhaltungsordner wählen',
      message: 'Wähle oder erstelle einen Ordner für deine Buchhaltungsdaten.',
      buttonLabel: 'Ordner wählen',
      properties: ['openDirectory', 'createDirectory']
    }

    const result = window
      ? await dialog.showOpenDialog(window, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions)

    if (result.canceled || result.filePaths.length === 0) {
      return {
        changed: false,
        canceled: true
      }
    }

    const newFolder = result.filePaths[0]

    const previousFolder = getAccountingFolder()

    try {
      // A folder inside a cloud-sync client (iCloud, Dropbox, Synology Drive, OneDrive) can
      // make these calls fail transiently while the sync agent is touching files; retry
      // instead of treating that as a hard failure.
      await withTransientFsRetry(() => accessSync(newFolder, constants.R_OK | constants.W_OK))

      closeDB()
      setAccountingFolder(newFolder)
      await withTransientFsRetry(() => initStores(newFolder))
      await withTransientFsRetry(() => initDB(newFolder))

      return {
        changed: true,
        folder: newFolder
      }
    } catch (error) {
      if (previousFolder) {
        try {
          setAccountingFolder(previousFolder)
          initStores(previousFolder)
          await initDB(previousFolder)
        } catch (restoreError) {
          console.error(
            'Failed to restore previous accounting folder after reset failure:',
            restoreError
          )
        }
      } else {
        resetAccountingFolder()
      }

      return {
        changed: false,
        canceled: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  })

  ipcMain.handle('settings:getAppHealth', async () => {
    const folder = getAccountingFolder()
    const dbConnected = (() => {
      try {
        const db = getDB()
        db.prepare('SELECT 1').get()
        return true
      } catch {
        return false
      }
    })()

    let lastBackupDate: string | null = null
    let backupCount = 0
    if (folder) {
      const backupsDir = path.join(folder, '.app', 'backups')
      if (existsSync(backupsDir)) {
        const files = (await readdir(backupsDir))
          .filter((f) => /^\d{4}-\d{2}-\d{2}(?:_\d+)?_accounting\.db$/.test(f))
          .sort()
          .reverse()
        backupCount = files.length
        if (files.length > 0) {
          const match = files[0].match(/^(\d{4}-\d{2}-\d{2})/)
          lastBackupDate = match ? match[1] : null
        }
      }
    }

    return {
      folder,
      dbConnected,
      status: dbConnected ? 'connected' : 'disconnected',
      lastCheckTime: new Date().toISOString(),
      lastBackupDate,
      backupCount
    }
  })
}

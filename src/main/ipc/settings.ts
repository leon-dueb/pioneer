import { ipcMain, dialog, BrowserWindow } from 'electron'
import {
  getSettingsStore,
  setAccountingFolder,
  getAccountingFolder,
  initStores,
  getCategoriesStore,
  getProjectsStore,
  ensureYearFolders
} from '../stores'
import { closeDB, initDB } from '../db'
import type { Settings } from '../../shared/types'
import {
  deleteGeminiApiKey,
  hasGeminiApiKey,
  setGeminiApiKey
} from '../lib/secure-secrets'
import { testGeminiApiKey } from '../lib/gemini-ocr'

export function registerSettingsHandlers(): void {
  ipcMain.handle('settings:getFolder', () => {
    return getAccountingFolder()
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

  ipcMain.handle('settings:getCategories', () => {
    return getCategoriesStore().store.categories
  })

  ipcMain.handle('settings:setCategories', (_, categories) => {
    getCategoriesStore().set('categories', categories)
  })

  ipcMain.handle('settings:getProjects', () => {
    return getProjectsStore().store.projects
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

  ipcMain.handle('settings:resetFolder', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    
    const result = await dialog.showOpenDialog(window!, {
      title: 'Buchhaltungsordner wählen',
      message: 'Wähle oder erstelle einen Ordner für deine Buchhaltungsdaten.',
      buttonLabel: 'Ordner wählen',
      properties: ['openDirectory', 'createDirectory']
    })

    if (!result.canceled && result.filePaths.length > 0) {
      const newFolder = result.filePaths[0]
      setAccountingFolder(newFolder)
      
      // Graciously pivot without restarting the Electron binary
      closeDB()
      initStores(newFolder)
      initDB(newFolder)
      
      window?.reload()
    }
  })
}

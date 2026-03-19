import { ipcMain, dialog, BrowserWindow } from 'electron'
import {
  getSettingsStore,
  setAccountingFolder,
  getAccountingFolder,
  initStores,
  getCategoriesStore,
  getProjectsStore
} from '../stores'
import { closeDB, initDB } from '../db'
import type { Settings } from '../../shared/types'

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

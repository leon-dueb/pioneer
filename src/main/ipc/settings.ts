import { ipcMain, app } from 'electron'
import { getSettingsStore, resetAccountingFolder } from '../stores'
import type { Settings } from '../../shared/types'

export function registerSettingsHandlers(): void {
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

  ipcMain.handle('settings:resetFolder', () => {
    resetAccountingFolder()
    app.relaunch()
    app.quit()
  })
}

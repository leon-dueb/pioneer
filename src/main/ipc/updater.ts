import { ipcMain } from 'electron'
import { checkForUpdates, getUpdaterState, installDownloadedUpdate } from '../lib/updater'

export function registerUpdaterHandlers(): void {
  ipcMain.handle('updater:getState', () => getUpdaterState())
  ipcMain.handle('updater:checkForUpdates', async () => checkForUpdates())
  ipcMain.handle('updater:installUpdate', async () => installDownloadedUpdate())
}

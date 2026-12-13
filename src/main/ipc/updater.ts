import { ipcMain } from 'electron'
import {
  checkForUpdates,
  getUpdaterState,
  initUpdater,
  installDownloadedUpdate,
  openDownloadPage
} from '../lib/updater'

/** Looks for a newer release once per launch; packaged builds only (see `initUpdater`). */
export function startUpdateCheck(): void {
  initUpdater()
}

export function registerUpdaterHandlers(): void {
  ipcMain.handle('updater:getState', () => getUpdaterState())
  ipcMain.handle('updater:checkForUpdates', async () => checkForUpdates())
  ipcMain.handle('updater:installUpdate', async () => installDownloadedUpdate())
  ipcMain.handle('updater:openDownloadPage', async () => openDownloadPage())
}

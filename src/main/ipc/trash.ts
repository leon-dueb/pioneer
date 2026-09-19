import { ipcMain } from 'electron'
import { getDB } from '../db'
import { getAccountingFolder } from '../stores'
import { createTrashService } from '../services/trash'

function trashService(): ReturnType<typeof createTrashService> {
  const folder = getAccountingFolder()
  if (!folder) {
    throw new Error('No accounting folder configured')
  }
  return createTrashService({ db: getDB(), folder })
}

export function registerTrashHandlers(): void {
  ipcMain.handle('trash:list', () => {
    return trashService().list()
  })

  ipcMain.handle('trash:restore', (_event, batchId: string) => {
    return trashService().restore(batchId)
  })
}

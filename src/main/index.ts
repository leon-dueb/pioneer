import { app, shell, BrowserWindow, dialog, Menu } from 'electron'
import { join } from 'path'
import { existsSync, statSync } from 'node:fs'
import icon from '../../resources/icon.png?asset'
import { getAccountingFolder, setAccountingFolder, resetAccountingFolder, initStores, getSettingsStore } from './stores'
import { initDB, closeDB } from './db'
import { registerSettingsHandlers } from './ipc/settings'
import { registerCustomersHandlers } from './ipc/customers'
import { registerTransactionHandlers } from './ipc/transactions'
import { registerInvoiceHandlers } from './ipc/invoices'
import { registerInvoiceItemHandlers } from './ipc/invoice-items'
import { registerAssetHandlers } from './ipc/assets'
import { registerOCRHandlers } from './ipc/ocr'
import { registerYearEndHandlers } from './ipc/year-end'
import { registerExportHandlers } from './ipc/exports'
import { registerTimeTrackingHandlers } from './ipc/time-tracking'
import { registerInvoiceTemplateHandlers } from './ipc/invoice-templates'
import { registerUpdaterHandlers } from './ipc/updater'
import { createBackupWithRetention, runFilesystemSyncCheck } from './lib/startup-maintenance'

// Must be set before app.whenReady() so macOS uses it as the menu bar app name
app.name = 'Pioneer'

let handlersRegistered = false

function setupMenu(): void {
  app.setAboutPanelOptions({
    applicationName: 'Pioneer',
    applicationVersion: app.getVersion(),
    copyright: `© ${new Date().getFullYear()} Leon Dübendorfer`
  })

  const template: Electron.MenuItemConstructorOptions[] = [
    // ── Pioneer ──────────────────────────────────────────────
    {
      label: 'Pioneer',
      submenu: [
        { label: 'About', role: 'about' },
        { type: 'separator' },
        {
          label: 'Settings',
          accelerator: 'CmdOrCtrl+,',
          click: () => {
            const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
            win?.webContents.send('app:navigate', '/settings')
          }
        },
        { type: 'separator' },
        { label: 'Dienste', role: 'services' },
        { type: 'separator' },
        { label: 'Pioneer ausblenden', role: 'hide' },
        { label: 'Andere ausblenden', role: 'hideOthers' },
        { label: 'Alle anzeigen', role: 'unhide' },
        { type: 'separator' },
        { label: 'Pioneer beenden', role: 'quit' }
      ]
    },
    // ── Bearbeiten ───────────────────────────────────────────
    {
      label: 'Bearbeiten',
      submenu: [
        { label: 'Rückgängig', role: 'undo' },
        { label: 'Wiederholen', role: 'redo' },
        { type: 'separator' },
        { label: 'Ausschneiden', role: 'cut' },
        { label: 'Kopieren', role: 'copy' },
        { label: 'Einsetzen', role: 'paste' },
        { label: 'Alle auswählen', role: 'selectAll' }
      ]
    },
    // ── Darstellung ──────────────────────────────────────────
    {
      label: 'Darstellung',
      submenu: [
        { label: 'Vollbild', role: 'togglefullscreen' }
      ]
    },
    // ── Fenster ──────────────────────────────────────────────
    {
      label: 'Fenster',
      role: 'window',
      submenu: [
        { label: 'Minimieren', role: 'minimize' },
        { label: 'Zoomen', role: 'zoom' },
        { type: 'separator' },
        { label: 'Alle in Vordergrund', role: 'front' }
      ]
    }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 1200,
    minHeight: 768,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    ...(process.platform === 'darwin' ? {
      titleBarStyle: 'hiddenInset' as const,
      trafficLightPosition: { x: 14, y: 14 },
    } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    mainWindow.setTitle('Pioneer')
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer based on electron-vite cli.
  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

/**
 * Show folder picker dialog for onboarding.
 * Returns selected folder path, or null if cancelled.
 */
async function showFolderPicker(): Promise<string | null> {
  if (process.platform === 'darwin') {
    app.focus({ steal: true })
  }

  const result = await dialog.showOpenDialog({
    title: 'Buchhaltungsordner wählen',
    message: 'Wähle oder erstelle einen Ordner für deine Buchhaltungsdaten.',
    buttonLabel: 'Ordner wählen',
    properties: ['openDirectory', 'createDirectory']
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return result.filePaths[0]
}

function isExistingDirectory(folderPath: string): boolean {
  try {
    return existsSync(folderPath) && statSync(folderPath).isDirectory()
  } catch {
    return false
  }
}

async function handleBootstrapError(error: unknown): Promise<void> {
  const message = error instanceof Error ? error.message : String(error)
  const result = await dialog.showMessageBox({
    type: 'error',
    title: 'Pioneer konnte nicht gestartet werden',
    message: 'Beim Starten ist ein Fehler aufgetreten.',
    detail: `Fehler: ${message}\n\nMögliche Ursachen:\n• Der Buchhaltungsordner ist nicht erreichbar\n• Die Datenbankdatei ist gesperrt (Cloud-Sync aktiv?)\n• Unzureichende Dateiberechtigungen`,
    buttons: ['Anderen Ordner wählen', 'App-Daten zurücksetzen', 'Beenden'],
    defaultId: 0,
    cancelId: 2,
    noLink: true
  })

  if (result.response === 0) {
    resetAccountingFolder()
    closeDB()
    try {
      await bootstrap()
    } catch (err) {
      await handleBootstrapError(err)
    }
  } else if (result.response === 1) {
    resetAccountingFolder()
    closeDB()
    await dialog.showMessageBox({
      type: 'info',
      title: 'Zurückgesetzt',
      message: 'Der gespeicherte Ordnerpfad wurde gelöscht. Pioneer wird jetzt beendet und beim nächsten Start neu eingerichtet.',
      buttons: ['OK']
    })
    app.quit()
  } else {
    app.quit()
  }
}

async function confirmContinueWithoutDb(accountingFolder: string): Promise<boolean> {
  const result = await dialog.showMessageBox({
    type: 'warning',
    title: 'Datenbank nicht gefunden',
    message: 'Im gewählten Buchhaltungsordner wurde keine bestehende Datenbank gefunden.',
    detail: `Pfad: ${accountingFolder}\n\nWenn dies der falsche Ordner ist, bitte jetzt einen anderen Ordner wählen.`,
    buttons: ['Anderen Ordner wählen', 'Trotzdem fortfahren'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  })

  return result.response === 1
}

/**
 * Bootstrap sequence:
 * 1. Check bootstrapStore for accounting_folder
 * 2. If null → show folder picker dialog
 * 3. Init per-folder stores
 * 4. Init database
 * 5. Create window
 */
async function bootstrap(): Promise<void> {
  let accountingFolder = getAccountingFolder()
  const hadStoredFolder = Boolean(accountingFolder)

  if (accountingFolder && !isExistingDirectory(accountingFolder)) {
    accountingFolder = null
  }

  // Onboarding: first-time setup
  if (!accountingFolder) {
    accountingFolder = await showFolderPicker()

    if (!accountingFolder) {
      // User cancelled — quit app
      app.quit()
      return
    }

    setAccountingFolder(accountingFolder)
  }

  const dbPath = join(accountingFolder, '.app', 'accounting.db')
  if (hadStoredFolder && !existsSync(dbPath)) {
    const continueWithFolder = await confirmContinueWithoutDb(accountingFolder)
    if (!continueWithFolder) {
      const reselectedFolder = await showFolderPicker()
      if (!reselectedFolder) {
        app.quit()
        return
      }

      accountingFolder = reselectedFolder
      setAccountingFolder(accountingFolder)
    }
  }

  // Initialize stores and database
  initStores(accountingFolder)
  initDB(accountingFolder)

  const autoBackupEnabled = getSettingsStore().get('app.auto_backup')
  if (autoBackupEnabled) {
    try {
      await createBackupWithRetention(accountingFolder)
    } catch (error) {
      console.warn('Database backup failed:', error)
    }
  }

  // Register all IPC handlers after stores are initialized (guard against double-registration on macOS activate)
  if (!handlersRegistered) {
    handlersRegistered = true
    registerSettingsHandlers()
    registerCustomersHandlers()
    registerTransactionHandlers()
    registerInvoiceHandlers()
    registerInvoiceItemHandlers()
    registerAssetHandlers()
    registerYearEndHandlers()
    registerOCRHandlers()
    registerExportHandlers()
    registerTimeTrackingHandlers()
    registerInvoiceTemplateHandlers()
    registerUpdaterHandlers()
  }

  // Create the main window
  const mainWindow = createWindow()

  // Startup file consistency check runs in background after UI is visible.
  mainWindow.webContents.once('did-finish-load', () => {
    setImmediate(() => {
      void runFilesystemSyncCheck(accountingFolder, mainWindow).catch((error) => {
        console.warn('Filesystem sync check failed:', error)
      })
    })
  })
}

// ─── App Lifecycle ───────────────────────────────────────────────

app.whenReady().then(async () => {
  // Lazy-load electron-toolkit after app is ready to avoid early access to electron.app
  const { electronApp, optimizer } = await import('@electron-toolkit/utils')

  if (process.platform === 'win32') {
    electronApp.setAppUserModelId('com.pioneer')
  }
  setupMenu()

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  bootstrap().catch(handleBootstrapError)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      bootstrap().catch(handleBootstrapError)
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  closeDB()
})

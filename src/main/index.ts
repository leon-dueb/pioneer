import { app, shell, BrowserWindow, dialog, Menu } from 'electron'
import { join } from 'path'
import { existsSync, statSync } from 'node:fs'
import icon from '../../resources/icon.png?asset'
import designTokens from '../../docs/design/system/tokens.json'
import { withTransientFsRetry } from './lib/fs-retry'

type MainRuntime = typeof import('./stores') &
  typeof import('./db') &
  typeof import('./ipc/settings') &
  typeof import('./ipc/customers') &
  typeof import('./ipc/transactions') &
  typeof import('./ipc/invoices') &
  typeof import('./ipc/documents') &
  typeof import('./ipc/invoice-items') &
  typeof import('./ipc/assets') &
  typeof import('./ipc/ocr') &
  typeof import('./ipc/year-end') &
  typeof import('./ipc/exports') &
  typeof import('./ipc/time-tracking') &
  typeof import('./ipc/invoice-templates') &
  typeof import('./ipc/trash') &
  typeof import('./ipc/updater') &
  typeof import('./lib/startup-maintenance')

type DevelopmentProfile = {
  booksFolder: string
  userDataFolder: string
}

// Must be set before app.whenReady() so macOS uses it as the menu bar app name
app.name = 'Pioneer'

// This must happen before any store or bookkeeping-folder mutation.
const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) {
  app.quit()
}

let handlersRegistered = false
let runtimePromise: Promise<MainRuntime> | null = null
let activeRuntime: MainRuntime | null = null

const developmentProfile = getDevelopmentProfile()

if (developmentProfile) {
  // Do this before importing electron-store or any app/store module.
  app.setPath('userData', developmentProfile.userDataFolder)
  console.info(`[pioneer-dev] isolated profile enabled: ${developmentProfile.booksFolder}`)
}

function getDevelopmentProfile(): DevelopmentProfile | null {
  if (app.isPackaged || process.env.PIONEER_DEV_PROFILE !== '1') {
    return null
  }

  const booksFolder = process.env.PIONEER_DEV_BOOKS_DIR
  const userDataFolder = process.env.PIONEER_DEV_USER_DATA_DIR
  if (!booksFolder || !userDataFolder) {
    throw new Error(
      'PIONEER_DEV_PROFILE requires PIONEER_DEV_BOOKS_DIR and PIONEER_DEV_USER_DATA_DIR'
    )
  }

  return { booksFolder, userDataFolder }
}

async function loadRuntimeModules(): Promise<MainRuntime> {
  // Each import() reads compiled chunks off disk; on a cloud-sync folder (iCloud, Dropbox,
  // Synology Drive, OneDrive) a freshly-written build can be mid-sync when Electron starts,
  // so any of these can transiently fail with EINTR. Retry each one independently.
  const modules = await Promise.all([
    withTransientFsRetry(() => import('./stores')),
    withTransientFsRetry(() => import('./db')),
    withTransientFsRetry(() => import('./ipc/settings')),
    withTransientFsRetry(() => import('./ipc/customers')),
    withTransientFsRetry(() => import('./ipc/transactions')),
    withTransientFsRetry(() => import('./ipc/invoices')),
    withTransientFsRetry(() => import('./ipc/documents')),
    withTransientFsRetry(() => import('./ipc/invoice-items')),
    withTransientFsRetry(() => import('./ipc/assets')),
    withTransientFsRetry(() => import('./ipc/ocr')),
    withTransientFsRetry(() => import('./ipc/year-end')),
    withTransientFsRetry(() => import('./ipc/exports')),
    withTransientFsRetry(() => import('./ipc/time-tracking')),
    withTransientFsRetry(() => import('./ipc/invoice-templates')),
    withTransientFsRetry(() => import('./ipc/trash')),
    withTransientFsRetry(() => import('./ipc/updater')),
    withTransientFsRetry(() => import('./lib/startup-maintenance'))
  ])

  return Object.assign({}, ...modules) as MainRuntime
}

async function getRuntime(): Promise<MainRuntime> {
  if (!runtimePromise) {
    runtimePromise = loadRuntimeModules().catch((error: unknown) => {
      // Don't cache a dead rejection — let the next caller (e.g. the "choose another
      // folder" retry, or macOS 'activate') get a fresh attempt instead of being stuck.
      runtimePromise = null
      throw error
    })
  }

  return runtimePromise
}

// The window paints the dark canvas until the renderer has applied the stored theme.
function windowBackground(): string {
  return designTokens.color.tokens.find((token) => token.name === 'bg-canvas')?.value.dark ?? ''
}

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
      submenu: [{ label: 'Vollbild', role: 'togglefullscreen' }]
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
    backgroundColor: windowBackground(),
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    ...(process.platform === 'darwin'
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 14, y: 14 }
        }
      : {}),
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
  if (developmentProfile) {
    console.error(`[pioneer-dev] synthetic bootstrap failed: ${message}`)
    app.quit()
    return
  }

  const runtime = await getRuntime()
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
    runtime.resetAccountingFolder()
    runtime.closeDB()
    try {
      await bootstrap()
    } catch (err) {
      await handleBootstrapError(err)
    }
  } else if (result.response === 1) {
    runtime.resetAccountingFolder()
    runtime.closeDB()
    await dialog.showMessageBox({
      type: 'info',
      title: 'Zurückgesetzt',
      message:
        'Der gespeicherte Ordnerpfad wurde gelöscht. Pioneer wird jetzt beendet und beim nächsten Start neu eingerichtet.',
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
  const runtime = await getRuntime()
  activeRuntime = runtime
  let accountingFolder = developmentProfile?.booksFolder ?? runtime.getAccountingFolder()
  const hadStoredFolder = !developmentProfile && Boolean(accountingFolder)

  if (accountingFolder && !isExistingDirectory(accountingFolder)) {
    accountingFolder = null
  }

  // Onboarding: first-time setup
  if (developmentProfile && !accountingFolder) {
    throw new Error('Synthetic books folder is not available')
  } else if (!accountingFolder) {
    accountingFolder = await showFolderPicker()

    if (!accountingFolder) {
      // User cancelled — quit app
      app.quit()
      return
    }

    runtime.setAccountingFolder(accountingFolder)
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
      runtime.setAccountingFolder(accountingFolder)
    }
  }

  // Initialize stores and database
  if (developmentProfile) {
    console.info('[pioneer-dev] normal bootstrap store bypassed')
  }
  // A folder inside a cloud-sync client (iCloud, Dropbox, Synology Drive, OneDrive) can make
  // these calls fail transiently while the sync agent is touching files; retry instead of
  // sending the user straight to the bootstrap-error dialog.
  await withTransientFsRetry(() => runtime.initStores(accountingFolder as string))
  await withTransientFsRetry(() => runtime.initDB(accountingFolder as string))

  try {
    runtime.reconcilePendingInvoicePdfs(runtime.getDB(), accountingFolder)
  } catch (error) {
    console.warn('Pending invoice PDF reconciliation failed:', error)
  }

  const autoBackupEnabled = runtime.getSettingsStore().get('app.auto_backup')
  if (autoBackupEnabled) {
    try {
      await runtime.createBackupWithRetention(accountingFolder)
    } catch (error) {
      console.warn('Database backup failed:', error)
    }
  }

  // Register all IPC handlers after stores are initialized (guard against double-registration on macOS activate)
  if (!handlersRegistered) {
    handlersRegistered = true
    runtime.registerSettingsHandlers()
    runtime.registerCustomersHandlers()
    runtime.registerTransactionHandlers()
    runtime.registerInvoiceHandlers()
    runtime.registerDocumentHandlers()
    runtime.registerInvoiceItemHandlers()
    runtime.registerAssetHandlers()
    runtime.registerYearEndHandlers()
    runtime.registerOCRHandlers()
    runtime.registerExportHandlers()
    runtime.registerTimeTrackingHandlers()
    runtime.registerInvoiceTemplateHandlers()
    runtime.registerTrashHandlers()
    runtime.registerUpdaterHandlers()
  }

  // Create the main window
  const mainWindow = createWindow()

  // Startup file consistency check runs in background after UI is visible.
  mainWindow.webContents.once('did-finish-load', () => {
    setImmediate(() => {
      void runtime.runFilesystemSyncCheck(accountingFolder, mainWindow).catch((error) => {
        console.warn('Filesystem sync check failed:', error)
      })
    })
  })
}

// ─── App Lifecycle ───────────────────────────────────────────────

if (hasSingleInstanceLock)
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
  activeRuntime?.closeDB()
})

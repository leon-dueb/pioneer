import { app, BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { AppUpdateState, UpdateProgress } from '../../shared/types'

let initialized = false

function nowIso(): string {
  return new Date().toISOString()
}

function createInitialState(): AppUpdateState {
  return {
    enabled: app.isPackaged,
    status: app.isPackaged ? 'idle' : 'disabled',
    currentVersion: app.getVersion(),
    latestVersion: null,
    lastCheckedAt: null,
    progress: null,
    error: null,
    releaseNotes: null,
    releaseName: null,
    releaseDate: null
  }
}

let updateState = createInitialState()

function broadcastState(): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send('updater:state', updateState)
    }
  }
}

function setState(patch: Partial<AppUpdateState>): AppUpdateState {
  updateState = {
    ...updateState,
    ...patch
  }
  broadcastState()
  return updateState
}

function normalizeReleaseNotes(releaseNotes: unknown): string | null {
  if (!releaseNotes) {
    return null
  }

  if (typeof releaseNotes === 'string') {
    return releaseNotes
  }

  if (Array.isArray(releaseNotes)) {
    const notes = releaseNotes
      .map((entry) => {
        if (typeof entry === 'string') {
          return entry
        }

        if (entry && typeof entry === 'object' && 'note' in entry) {
          return String((entry as { note?: unknown }).note ?? '')
        }

        return ''
      })
      .filter(Boolean)

    return notes.length > 0 ? notes.join('\n\n') : null
  }

  return null
}

function normalizeProgress(progress: UpdateProgress): UpdateProgress {
  return {
    percent: progress.percent,
    transferred: progress.transferred,
    total: progress.total,
    bytesPerSecond: progress.bytesPerSecond
  }
}

export function initUpdater(): AppUpdateState {
  if (initialized) {
    return updateState
  }

  initialized = true
  updateState = createInitialState()

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  if (!app.isPackaged) {
    broadcastState()
    return updateState
  }

  autoUpdater.on('checking-for-update', () => {
    setState({
      status: 'checking',
      error: null,
      progress: null,
      lastCheckedAt: nowIso()
    })
  })

  autoUpdater.on('update-available', (info) => {
    setState({
      status: 'downloading',
      latestVersion: info.version,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      releaseName: info.releaseName ?? null,
      releaseDate: info.releaseDate ?? null,
      error: null
    })
  })

  autoUpdater.on('download-progress', (progress) => {
    setState({
      status: 'downloading',
      progress: normalizeProgress(progress),
      error: null
    })
  })

  autoUpdater.on('update-not-available', (info) => {
    setState({
      status: 'not-available',
      latestVersion: info.version ?? updateState.currentVersion,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      releaseName: info.releaseName ?? null,
      releaseDate: info.releaseDate ?? null,
      progress: null,
      error: null,
      lastCheckedAt: nowIso()
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    setState({
      status: 'downloaded',
      latestVersion: info.version,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      releaseName: info.releaseName ?? null,
      releaseDate: info.releaseDate ?? null,
      progress: null,
      error: null,
      lastCheckedAt: nowIso()
    })
  })

  autoUpdater.on('error', (error) => {
    setState({
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      progress: null,
      lastCheckedAt: nowIso()
    })
  })

  void checkForUpdates()

  return updateState
}

export function getUpdaterState(): AppUpdateState {
  return updateState
}

export async function checkForUpdates(): Promise<AppUpdateState> {
  if (!initialized) {
    initUpdater()
  }

  if (!app.isPackaged) {
    return updateState
  }

  setState({
    status: 'checking',
    error: null,
    progress: null,
    lastCheckedAt: nowIso()
  })

  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    setState({
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      progress: null,
      lastCheckedAt: nowIso()
    })
  }

  return updateState
}

export async function installDownloadedUpdate(): Promise<{ started: boolean; reason?: string }> {
  if (!initialized) {
    initUpdater()
  }

  if (!app.isPackaged) {
    return { started: false, reason: 'disabled' }
  }

  if (updateState.status !== 'downloaded') {
    return { started: false, reason: 'update-not-ready' }
  }

  setState({
    status: 'installing'
  })

  autoUpdater.quitAndInstall(false, true)
  return { started: true }
}

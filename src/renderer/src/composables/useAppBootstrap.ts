import { computed, ref } from 'vue'
import type { ComputedRef } from 'vue'
import { initAppState, runYearChangeoverCheck } from './useAppState'

export type AppBootstrapState = 'loading' | 'needs-folder' | 'initializing' | 'ready' | 'error'

type InitFailureReason =
  | 'no-folder'
  | 'folder-not-accessible'
  | 'stores-not-initialized'
  | 'settings-unreadable'

const state = ref<AppBootstrapState>('loading')
const folderPath = ref<string | null>(null)
const reason = ref<InitFailureReason | null>(null)
const errorMessage = ref<string | null>(null)
const busy = ref(false)

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error(`${label} Timeout nach ${timeoutMs}ms`))
    }, timeoutMs)
  })

  try {
    return await Promise.race([promise, timeoutPromise])
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle)
    }
  }
}

function hasSettingsBridge(): boolean {
  const bridge = (window as Window & { api?: Window['api'] }).api
  return Boolean(
    bridge &&
    bridge.settings &&
    typeof bridge.settings.checkInitialized === 'function' &&
    typeof bridge.settings.resetFolder === 'function'
  )
}

async function waitForBridge(timeoutMs = 5000): Promise<boolean> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (hasSettingsBridge()) return true
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return hasSettingsBridge()
}

async function initializeInternal(): Promise<void> {
  if (busy.value) {
    return
  }

  busy.value = true
  state.value = 'loading'
  errorMessage.value = null

  try {
    const bridgeReady = await waitForBridge()
    if (!bridgeReady) {
      state.value = 'error'
      errorMessage.value = 'Bridge API konnte nicht initialisiert werden. Bitte Fenster neu laden.'
      return
    }

    const status = await withTimeout(
      window.api.settings.checkInitialized(),
      10000,
      'checkInitialized'
    )

    if (!status.ready) {
      reason.value = status.reason
      folderPath.value = status.folder
      errorMessage.value = status.message
      state.value = 'needs-folder'
      return
    }

    reason.value = null
    folderPath.value = status.folder
    state.value = 'initializing'

    await withTimeout(initAppState(), 10000, 'initAppState')
    state.value = 'ready'
    errorMessage.value = null

    // Do not block first render on optional yearly follow-up dialogs.
    void runYearChangeoverCheck().catch((error) => {
      console.warn('Year changeover check failed:', error)
    })
  } catch (error) {
    state.value = 'error'
    errorMessage.value = error instanceof Error ? error.message : String(error)
  } finally {
    busy.value = false
  }
}

async function selectFolder(): Promise<void> {
  if (busy.value) {
    return
  }

  if (!hasSettingsBridge()) {
    const bridgeReady = await waitForBridge()
    if (!bridgeReady) {
      state.value = 'error'
      errorMessage.value = 'Bridge API konnte nicht initialisiert werden. Bitte Fenster neu laden.'
      return
    }
  }

  busy.value = true
  try {
    const result = await window.api.settings.resetFolder()

    if (result.changed) {
      busy.value = false
      await initializeInternal()
      return
    }

    if (!result.canceled) {
      state.value = 'error'
      errorMessage.value = result.error
      return
    }

    state.value = 'needs-folder'
  } catch (error) {
    state.value = 'error'
    errorMessage.value = error instanceof Error ? error.message : String(error)
  } finally {
    busy.value = false
  }
}

export function useAppBootstrap(): {
  state: typeof state
  isReady: ComputedRef<boolean>
  folderPath: typeof folderPath
  reason: typeof reason
  errorMessage: typeof errorMessage
  busy: typeof busy
  start: () => Promise<void>
  retry: () => Promise<void>
  selectFolder: () => Promise<void>
} {
  const isReady = computed(() => state.value === 'ready')

  return {
    state,
    isReady,
    folderPath,
    reason,
    errorMessage,
    busy,
    start: initializeInternal,
    retry: initializeInternal,
    selectFolder
  }
}

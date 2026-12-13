import { onBeforeUnmount, ref, type Ref } from 'vue'
import type { AppUpdateState } from '../../../shared/types'

export function useUpdater(): {
  state: Ref<AppUpdateState | null>
  isChecking: Ref<boolean>
  isInstalling: Ref<boolean>
  checkForUpdates: () => Promise<void>
  installUpdate: () => Promise<void>
  openDownloadPage: () => Promise<void>
} {
  const state = ref<AppUpdateState | null>(null)
  const isChecking = ref(false)
  const isInstalling = ref(false)
  let removeListener: (() => void) | null = null

  const ensureInitialized = async (): Promise<void> => {
    try {
      state.value = await window.api.updater.getState()
    } catch (error) {
      console.warn('Updater initialization failed:', error)
      state.value = null
      return
    }

    if (!removeListener) {
      removeListener = window.api.updater.onStateChanged((nextState): void => {
        state.value = nextState
      })
    }
  }

  const checkForUpdates = async (): Promise<void> => {
    isChecking.value = true
    try {
      state.value = await window.api.updater.checkForUpdates()
    } finally {
      isChecking.value = false
    }
  }

  const installUpdate = async (): Promise<void> => {
    isInstalling.value = true
    try {
      await window.api.updater.installUpdate()
    } finally {
      isInstalling.value = false
    }
  }

  const openDownloadPage = (): Promise<void> => window.api.updater.openDownloadPage()

  void ensureInitialized()

  onBeforeUnmount(() => {
    removeListener?.()
    removeListener = null
  })

  return {
    state,
    isChecking,
    isInstalling,
    checkForUpdates,
    installUpdate,
    openDownloadPage
  }
}

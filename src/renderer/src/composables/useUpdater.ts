import { onBeforeUnmount, ref } from 'vue'
import type { AppUpdateState } from '../../../shared/types'

export function useUpdater() {
  const state = ref<AppUpdateState | null>(null)
  const isChecking = ref(false)
  const isInstalling = ref(false)
  let removeListener: (() => void) | null = null

  const ensureInitialized = async () => {
    try {
      state.value = await window.api.updater.getState()
    } catch (error) {
      console.warn('Updater initialization failed:', error)
      state.value = null
      return
    }

    if (!removeListener) {
      removeListener = window.api.updater.onStateChanged((nextState) => {
        state.value = nextState
      })
    }
  }

  const checkForUpdates = async () => {
    isChecking.value = true
    try {
      state.value = await window.api.updater.checkForUpdates()
    } finally {
      isChecking.value = false
    }
  }

  const installUpdate = async () => {
    isInstalling.value = true
    try {
      await window.api.updater.installUpdate()
    } finally {
      isInstalling.value = false
    }
  }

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
    installUpdate
  }
}
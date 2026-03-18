import { ref } from 'vue'
import type { Settings } from '../../../shared/types'

export const activeYear = ref(new Date().getFullYear())
export const settingsState = ref<Settings | null>(null)

export async function initAppState() {
  const currentSettings = await window.api.settings.get()
  settingsState.value = currentSettings
  activeYear.value = currentSettings.app.active_year
}

export async function updateActiveYear(year: number) {
  activeYear.value = year
  await window.api.settings.setActiveYear(year)
}

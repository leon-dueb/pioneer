import { ref } from 'vue'
import type { Settings } from '../../../shared/types'
import { useDialog } from './useDialog'
import { useFeedback } from './useFeedback'

export const activeYear = ref(new Date().getFullYear())
export const settingsState = ref<Settings | null>(null)

export async function initAppState(): Promise<void> {
  const currentSettings = await window.api.settings.get()
  settingsState.value = currentSettings
  activeYear.value = currentSettings.app.active_year
}

export async function updateActiveYear(year: number): Promise<void> {
  activeYear.value = year
  await window.api.settings.setActiveYear(year)
  if (settingsState.value) {
    settingsState.value.app.active_year = year
  }
}

function parseCurrencyInput(raw: string): number | null {
  const normalized = raw.trim().replaceAll("'", '').replace(',', '.')
  if (!normalized) {
    return null
  }

  const parsed = Number.parseFloat(normalized)
  if (!Number.isFinite(parsed)) {
    return null
  }

  return Math.round(parsed * 100) / 100
}

export async function runYearChangeoverCheck(): Promise<void> {
  const dialog = useDialog()
  const { showError, showInfo } = useFeedback()

  if (!settingsState.value) {
    await initAppState()
  }

  const settings = settingsState.value
  if (!settings) {
    return
  }

  const currentYear = new Date().getFullYear()
  const configuredYear = settings.app.active_year

  if (configuredYear >= currentYear) {
    return
  }

  const shouldStart = await dialog.confirm({
    title: 'Neues Jahr starten',
    message: `Neues Jahr ${currentYear} starten?`,
    confirmText: 'Jahr starten',
    cancelText: 'Abbrechen',
  })
  if (!shouldStart) {
    return
  }

  const previousYear = currentYear - 1
  const previousSnapshot = await window.api.yearEnd.get(previousYear)

  if (!previousSnapshot) {
    let bankBalance: number | null = null

    while (bankBalance === null) {
      const input = await dialog.prompt({
        title: `Vorjahreswert ${previousYear}`,
        message: `Für ${previousYear} existiert noch kein Jahresabschluss-Snapshot. Bitte Bankbestand per 31.12.${previousYear} in CHF eingeben:`,
        inputLabel: 'Bankbestand in CHF',
        placeholder: '0',
        defaultValue: '0',
        confirmText: 'Speichern',
        cancelText: 'Abbrechen',
      })

      if (input === null) {
        const fallback = await dialog.confirm({
          title: 'Leere Eingabe',
          message: 'Keine Eingabe erkannt. Soll 0 CHF gespeichert werden?',
          confirmText: '0 CHF speichern',
          cancelText: 'Zurück',
        })
        if (fallback) {
          bankBalance = 0
        }
        continue
      }

      const parsed = parseCurrencyInput(input)
      if (parsed === null) {
        showError('Bitte eine gueltige Zahl eingeben (z.B. 12500.50).')
        continue
      }

      bankBalance = parsed
    }

    await window.api.yearEnd.upsert(previousYear, {
      bank_balance: bankBalance
    })
  }

  await updateActiveYear(currentYear)
  showInfo(`Aktives Jahr wurde auf ${currentYear} gesetzt.`)
}

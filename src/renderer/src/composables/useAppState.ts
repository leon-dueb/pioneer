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

  const shouldStart = confirm(`Neues Jahr ${currentYear} starten?`)
  if (!shouldStart) {
    return
  }

  const previousYear = currentYear - 1
  const previousSnapshot = await window.api.yearEnd.get(previousYear)

  if (!previousSnapshot) {
    let bankBalance: number | null = null

    while (bankBalance === null) {
      const input = prompt(
        `Für ${previousYear} existiert noch kein Jahresabschluss-Snapshot.\nBitte Bankbestand per 31.12.${previousYear} in CHF eingeben:`,
        '0'
      )

      if (input === null) {
        const fallback = confirm('Keine Eingabe erkannt. Soll 0 CHF gespeichert werden?')
        if (fallback) {
          bankBalance = 0
        }
        continue
      }

      const parsed = parseCurrencyInput(input)
      if (parsed === null) {
        alert('Bitte eine gueltige Zahl eingeben (z.B. 12500.50).')
        continue
      }

      bankBalance = parsed
    }

    await window.api.yearEnd.upsert(previousYear, {
      bank_balance: bankBalance
    })
  }

  await updateActiveYear(currentYear)
  alert(`Aktives Jahr wurde auf ${currentYear} gesetzt.`)
}

import Store from 'electron-store'
import path from 'node:path'
import { mkdirSync } from 'node:fs'
import type { BootstrapConfig, Settings, Category, Project } from '../shared/types'

// ─── Bootstrap Store ─────────────────────────────────────────────
// Lives in ~/Library/Application Support/Pioneer/
// Only stores the path to the accounting folder.

const bootstrapStore = new Store<BootstrapConfig>({
  name: 'bootstrap',
  defaults: {
    accounting_folder: null
  }
})

export function getAccountingFolder(): string | null {
  return bootstrapStore.get('accounting_folder')
}

export function setAccountingFolder(folderPath: string): void {
  bootstrapStore.set('accounting_folder', folderPath)
}

export function resetAccountingFolder(): void {
  bootstrapStore.delete('accounting_folder')
}

export function ensureYearFolders(year: number): void {
  const accountingFolder = getAccountingFolder()
  if (!accountingFolder) {
    return
  }

  // Keep both folder aliases for compatibility with old/new conventions.
  mkdirSync(path.join(accountingFolder, year.toString(), 'REC'), { recursive: true })
  mkdirSync(path.join(accountingFolder, year.toString(), 'INV'), { recursive: true })
  mkdirSync(path.join(accountingFolder, year.toString(), 'Receipts'), { recursive: true })
  mkdirSync(path.join(accountingFolder, year.toString(), 'Invoices'), { recursive: true })
}

// ─── Per-Folder Stores ───────────────────────────────────────────
// Live in {accountingFolder}/.app/

let settingsStore: Store<Settings> | null = null
let categoriesStore: Store<{ categories: Category[] }> | null = null
let projectsStore: Store<{ projects: Project[] }> | null = null

const DEFAULT_CATEGORIES: Category[] = [
  { name: 'Software', is_deductible: true },
  { name: 'Hardware', is_deductible: true },
  { name: 'Büromaterial', is_deductible: true },
  { name: 'Abonnements', is_deductible: true },
  { name: 'Telefon/Internet', is_deductible: true },
  { name: 'Hosting/Cloud', is_deductible: true },
  { name: 'Reisen/Transport', is_deductible: true },
  { name: 'Verpflegung', is_deductible: true },
  { name: 'Versicherungen', is_deductible: true },
  { name: 'Steuern/AHV', is_deductible: false },
  { name: 'Übrige', is_deductible: true }
]

/**
 * Initialize all per-folder stores in {accountingFolder}/.app/
 * Must be called after bootstrapStore provides the folder path.
 */
export function initStores(accountingFolder: string): void {
  const appDir = path.join(accountingFolder, '.app')
  mkdirSync(appDir, { recursive: true })

  settingsStore = new Store<Settings>({
    name: 'settings',
    cwd: appDir,
    defaults: {
      company: {
        name: '',
        street: '',
        street_number: '',
        zip: '',
        city: '',
        country: 'CH',
        email: '',
        phone: '',
        iban: ''
      },
      accounts: [
        {
          name: 'Geschäftskonto',
          type: 'business',
          is_default: true
        }
      ],
      app: {
        language: 'de',
        active_year: new Date().getFullYear(),
        auto_backup: true
      }
    }
  })

  categoriesStore = new Store<{ categories: Category[] }>({
    name: 'categories',
    cwd: appDir,
    defaults: {
      categories: DEFAULT_CATEGORIES
    }
  })

  projectsStore = new Store<{ projects: Project[] }>({
    name: 'projects',
    cwd: appDir,
    defaults: {
      projects: []
    }
  })

  const currentYear = settingsStore.get('app.active_year')
  ensureYearFolders(currentYear)
}

// ─── Store Getters ───────────────────────────────────────────────

export function getSettingsStore(): Store<Settings> {
  if (!settingsStore) throw new Error('Settings store not initialized. Call initStores() first.')
  return settingsStore
}

export function getCategoriesStore(): Store<{ categories: Category[] }> {
  if (!categoriesStore)
    throw new Error('Categories store not initialized. Call initStores() first.')
  return categoriesStore
}

export function getProjectsStore(): Store<{ projects: Project[] }> {
  if (!projectsStore) throw new Error('Projects store not initialized. Call initStores() first.')
  return projectsStore
}

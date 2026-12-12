import Store from 'electron-store'
import path from 'node:path'
import { mkdirSync } from 'node:fs'
import type { BootstrapConfig, Settings, Category, Project } from '../shared/types'
import { AHV_CATEGORY_NAME } from './lib/ahv-rates'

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

  mkdirSync(path.join(accountingFolder, year.toString(), 'REC'), { recursive: true })
  mkdirSync(path.join(accountingFolder, year.toString(), 'INV'), { recursive: true })
}

// ─── Per-Folder Stores ───────────────────────────────────────────
// Live in {accountingFolder}/.app/

let settingsStore: Store<Settings> | null = null
let categoriesStore: Store<{ categories: Category[] }> | null = null
let projectsStore: Store<{ projects: Project[] }> | null = null
let initializedStoresFolder: string | null = null

const DEFAULT_CATEGORIES: Category[] = [
  { name: 'Software', is_deductible: true, is_archived: false },
  { name: 'Hardware', is_deductible: true, is_archived: false },
  { name: 'Büromaterial', is_deductible: true, is_archived: false },
  { name: 'Abonnements', is_deductible: true, is_archived: false },
  { name: 'Telefon/Internet', is_deductible: true, is_archived: false },
  { name: 'Hosting/Cloud', is_deductible: true, is_archived: false },
  { name: 'Reisen/Transport', is_deductible: true, is_archived: false },
  { name: 'Verpflegung', is_deductible: true, is_archived: false },
  { name: 'Versicherungen', is_deductible: true, is_archived: false },
  { name: AHV_CATEGORY_NAME, is_deductible: true, is_archived: false },
  { name: 'Steuern', is_deductible: false, is_archived: false },
  { name: 'Übrige', is_deductible: true, is_archived: false }
]

/**
 * Initialize all per-folder stores in {accountingFolder}/.app/
 * Must be called after bootstrapStore provides the folder path.
 */
export function initStores(accountingFolder: string): void {
  if (
    initializedStoresFolder === accountingFolder &&
    settingsStore &&
    categoriesStore &&
    projectsStore
  ) {
    return
  }

  const appDir = path.join(accountingFolder, '.app')
  const templatesDir = path.join(appDir, 'templates')
  mkdirSync(appDir, { recursive: true })
  mkdirSync(templatesDir, { recursive: true })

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
        auto_backup: true,
        fak_enabled: false,
        fak_rate_percent: null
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
  // Books set up before AHV became its own deductible category still have only the combined,
  // non-deductible "Steuern/AHV". Offer the new category; the old one and its bookings stay as
  // they are, and the year-end checks point at AHV bookings that are still non-deductible.
  const existingCategories = categoriesStore.get('categories')
  if (!existingCategories.some((category) => category.name === AHV_CATEGORY_NAME)) {
    categoriesStore.set('categories', [
      ...existingCategories,
      { name: AHV_CATEGORY_NAME, is_deductible: true, is_archived: false }
    ])
  }

  projectsStore = new Store<{ projects: Project[] }>({
    name: 'projects',
    cwd: appDir,
    defaults: {
      projects: []
    }
  })

  const currentYear = settingsStore.get('app.active_year')
  ensureYearFolders(currentYear)

  // Normalize accounts to exactly the two standard buckets.
  // Any legacy custom accounts are replaced by Geschäftskonto + Privatkonto.
  const currentAccounts = settingsStore.get('accounts') as Settings['accounts']
  const hasGeschaeft = currentAccounts.some(
    (a) => a.name === 'Geschäftskonto' && a.type === 'business'
  )
  const hasPrivat = currentAccounts.some((a) => a.name === 'Privatkonto' && a.type === 'private')
  if (!hasGeschaeft || !hasPrivat) {
    settingsStore.set('accounts', [
      { name: 'Geschäftskonto', type: 'business', is_default: true },
      { name: 'Privatkonto', type: 'private', is_default: false }
    ])
  }

  initializedStoresFolder = accountingFolder
}

export function getInitializedStoresFolder(): string | null {
  return initializedStoresFolder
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

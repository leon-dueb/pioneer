import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  Transaction,
  Customer,
  Invoice,
  Asset,
  YearEndSnapshot,
  Settings,
  Category,
  Project
} from '../shared/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      settings: {
        get: () => Promise<Settings>
        getFolder: () => Promise<string | null>
        setCompany: (companyData: Partial<Settings['company']>) => Promise<void>
        setAccounts: (accounts: Settings['accounts']) => Promise<void>
        setActiveYear: (year: number) => Promise<void>
        resetFolder: () => Promise<void>
        getCategories: () => Promise<Category[]>
        setCategories: (categories: Category[]) => Promise<void>
        getProjects: () => Promise<Project[]>
        setProjects: (projects: Project[]) => Promise<void>
      }
      customers: {
        list: () => Promise<Customer[]>
        get: (id: number) => Promise<Customer | null>
        create: (data: Omit<Customer, 'id' | 'created_at' | 'deleted_at'>) => Promise<Customer>
        update: (id: number, data: Partial<Customer>) => Promise<Customer>
        softDelete: (id: number) => Promise<void>
      }
      transactions: {
        list: (year: number) => Promise<Transaction[]>
        create: (
          data: Omit<Transaction, 'id' | 'created_at' | 'deleted_at'>
        ) => Promise<Transaction>
        update: (id: number, data: Partial<Transaction>) => Promise<Transaction>
        softDelete: (id: number) => Promise<void>
        saveReceipt: (originalPath: string, year: number, formatStr: string) => Promise<string>
      }
      invoices: {
        list: () => Promise<Invoice[]>
        get: (id: number) => Promise<Invoice | null>
        create: (data: Omit<Invoice, 'id' | 'created_at' | 'deleted_at'>) => Promise<Invoice>
        update: (id: number, data: Partial<Invoice>) => Promise<Invoice>
        softDelete: (id: number) => Promise<void>
      }
      assets: {
        list: () => Promise<Asset[]>
        get: (id: number) => Promise<Asset | null>
        create: (
          data: Omit<
            Asset,
            | 'id'
            | 'created_at'
            | 'deleted_at'
            | 'status'
            | 'sold_at'
            | 'sale_price'
            | 'transaction_id'
          >
        ) => Promise<Asset>
        update: (id: number, data: Partial<Asset>) => Promise<Asset>
        softDelete: (id: number) => Promise<void>
        sell: (id: number, date: string, price: number) => Promise<Asset>
      }
      yearEnd: {
        get: (year: number) => Promise<YearEndSnapshot | null>
        upsert: (year: number, data: Partial<YearEndSnapshot>) => Promise<YearEndSnapshot>
        finalize: (year: number) => Promise<YearEndSnapshot>
        unfinalize: (year: number) => Promise<YearEndSnapshot>
      }
    }
  }
}

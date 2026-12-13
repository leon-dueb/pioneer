import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  Settings,
  Customer,
  Transaction,
  Invoice,
  InvoiceItem,
  Asset,
  YearEndSnapshot,
  Category,
  Project,
  OCRScanResult,
  TimeEntry,
  TimeEntryCreateInput,
  TimeEntryUpdateInput,
  InvoiceTemplateCreateInput,
  InvoiceTemplateListItem,
  AppUpdateState,
  YearListQuery,
  YearListResult
} from '../shared/types'
import type {
  ImportIncomeInput,
  ImportIncomeResult,
  InvoicePaymentResult,
  PaymentInput,
  InvoiceDraftInput,
  PdfResult,
  RestoreResult,
  SaveExpenseInput,
  SaveInvoiceInput,
  UpdateImportedInvoiceInput,
  TrashItem,
  OverviewReport,
  YearEndReport,
  InvoiceCreateInput,
  TransactionCreateInput,
  AppCommand
} from '../shared/contracts'

// Custom APIs for renderer
const api = {
  settings: {
    checkInitialized: () => ipcRenderer.invoke('settings:checkInitialized'),
    get: () => ipcRenderer.invoke('settings:get'),
    getFolder: () => ipcRenderer.invoke('settings:getFolder'),
    setCompany: (companyData: Partial<Settings['company']>) =>
      ipcRenderer.invoke('settings:setCompany', companyData),
    setAccounts: (accounts: Settings['accounts']) =>
      ipcRenderer.invoke('settings:setAccounts', accounts),
    setActiveYear: (year: number) => ipcRenderer.invoke('settings:setActiveYear', year),
    setFakConfig: (config: { enabled: boolean; ratePercent: number | null }) =>
      ipcRenderer.invoke('settings:setFakConfig', config),
    resetFolder: () => ipcRenderer.invoke('settings:resetFolder'),
    getCategories: () => ipcRenderer.invoke('settings:getCategories'),
    getActiveCategories: () => ipcRenderer.invoke('settings:getActiveCategories'),
    setCategories: (categories: Category[]) =>
      ipcRenderer.invoke('settings:setCategories', categories),
    getProjects: () => ipcRenderer.invoke('settings:getProjects'),
    getActiveProjects: () => ipcRenderer.invoke('settings:getActiveProjects'),
    setProjects: (projects: Project[]) => ipcRenderer.invoke('settings:setProjects', projects),
    getGeminiKeyStatus: () => ipcRenderer.invoke('settings:getGeminiKeyStatus'),
    setGeminiKey: (apiKey: string) => ipcRenderer.invoke('settings:setGeminiKey', apiKey),
    testGeminiKey: (apiKey: string | null) => ipcRenderer.invoke('settings:testGeminiKey', apiKey),
    deleteGeminiKey: () => ipcRenderer.invoke('settings:deleteGeminiKey'),
    getAppHealth: () => ipcRenderer.invoke('settings:getAppHealth')
  },
  customers: {
    list: () => ipcRenderer.invoke('customers:list'),
    get: (id: number) => ipcRenderer.invoke('customers:get', id),
    create: (data: Omit<Customer, 'id' | 'created_at' | 'deleted_at'>) =>
      ipcRenderer.invoke('customers:create', data),
    update: (id: number, data: Partial<Customer>) =>
      ipcRenderer.invoke('customers:update', id, data),
    softDelete: (id: number) => ipcRenderer.invoke('customers:softDelete', id)
  },
  transactions: {
    list: (year: number) => ipcRenderer.invoke('transactions:list', year),
    listPaged: (query: YearListQuery): Promise<YearListResult<Transaction>> =>
      ipcRenderer.invoke('transactions:listPaged', query),
    get: (id: number) => ipcRenderer.invoke('transactions:get', id),
    countByCategory: (categoryName: string) =>
      ipcRenderer.invoke('transactions:countByCategory', categoryName),
    create: (data: TransactionCreateInput) => ipcRenderer.invoke('transactions:create', data),
    update: (id: number, data: Partial<Transaction>) =>
      ipcRenderer.invoke('transactions:update', id, data),
    softDelete: (id: number) => ipcRenderer.invoke('transactions:softDelete', id),
    getNextReceiptNumber: (year: number) =>
      ipcRenderer.invoke('transactions:getNextReceiptNumber', year),
    pickAndSaveReceipt: (year: number, baseName: string) =>
      ipcRenderer.invoke('transactions:pickAndSaveReceipt', year, baseName),
    saveReceiptBuffer: (year: number, baseName: string, payload: { base64: string; ext: string }) =>
      ipcRenderer.invoke('transactions:saveReceiptBuffer', year, baseName, payload),
    openReceipt: (relativePath: string) =>
      ipcRenderer.invoke('transactions:openReceipt', relativePath),
    openReceiptFile: (relativePath: string): Promise<void> =>
      ipcRenderer.invoke('transactions:openReceiptFile', relativePath),
    getReceiptPreview: (relativePath: string) =>
      ipcRenderer.invoke('transactions:getReceiptPreview', relativePath),
    saveExpense: (input: SaveExpenseInput): Promise<Transaction> =>
      ipcRenderer.invoke('transactions:saveExpense', input),
    recordPayment: (id: number, input: PaymentInput): Promise<Transaction> =>
      ipcRenderer.invoke('transactions:recordPayment', id, input),
    undoPayment: (id: number): Promise<Transaction> =>
      ipcRenderer.invoke('transactions:undoPayment', id)
  },
  invoices: {
    list: (year: number) => ipcRenderer.invoke('invoices:list', year),
    listPaged: (query: YearListQuery): Promise<YearListResult<Invoice>> =>
      ipcRenderer.invoke('invoices:listPaged', query),
    get: (id: number) => ipcRenderer.invoke('invoices:get', id),
    create: (data: InvoiceCreateInput) => ipcRenderer.invoke('invoices:create', data),
    update: (id: number, data: Partial<Invoice>) => ipcRenderer.invoke('invoices:update', id, data),
    markSent: (id: number) => ipcRenderer.invoke('invoices:markSent', id),
    generatePdf: (id: number) => ipcRenderer.invoke('invoices:generatePdf', id),
    regenerateIfSent: (id: number) => ipcRenderer.invoke('invoices:regenerateIfSent', id),
    openPdf: (relativePath: string) => ipcRenderer.invoke('invoices:openPdf', relativePath),
    getPdfPreview: (id: number) => ipcRenderer.invoke('invoices:getPdfPreview', id),
    cancel: (id: number) => ipcRenderer.invoke('invoices:cancel', id),
    markPaid: (id: number, payment: PaymentInput): Promise<InvoicePaymentResult> =>
      ipcRenderer.invoke('invoices:markPaid', id, payment),
    undoPayment: (id: number) => ipcRenderer.invoke('invoices:undoPayment', id),
    softDelete: (id: number) => ipcRenderer.invoke('invoices:softDelete', id),
    save: (input: SaveInvoiceInput): Promise<Invoice> => ipcRenderer.invoke('invoices:save', input),
    previewDraft: (draft: InvoiceDraftInput): Promise<PdfResult> =>
      ipcRenderer.invoke('invoices:previewDraft', draft),
    importPdf: (input: ImportIncomeInput): Promise<ImportIncomeResult> =>
      ipcRenderer.invoke('invoices:importPdf', input),
    replaceImportedPdf: (id: number, input: ImportIncomeInput): Promise<Invoice> =>
      ipcRenderer.invoke('invoices:replaceImportedPdf', id, input),
    updateImported: (id: number, input: UpdateImportedInvoiceInput): Promise<Invoice> =>
      ipcRenderer.invoke('invoices:updateImported', id, input),
    uncancel: (id: number): Promise<Invoice> => ipcRenderer.invoke('invoices:uncancel', id)
  },
  invoiceItems: {
    list: (invoiceId: number) => ipcRenderer.invoke('invoiceItems:list', invoiceId),
    get: (id: number) => ipcRenderer.invoke('invoiceItems:get', id),
    create: (data: Omit<InvoiceItem, 'id' | 'created_at' | 'deleted_at'>) =>
      ipcRenderer.invoke('invoiceItems:create', data),
    update: (id: number, data: Partial<InvoiceItem>) =>
      ipcRenderer.invoke('invoiceItems:update', id, data),
    softDelete: (id: number) => ipcRenderer.invoke('invoiceItems:softDelete', id)
  },
  assets: {
    list: () => ipcRenderer.invoke('assets:list'),
    get: (id: number) => ipcRenderer.invoke('assets:get', id),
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
        | 'purchase_transaction_id'
      >
    ) => ipcRenderer.invoke('assets:create', data),
    update: (id: number, data: Partial<Asset>) => ipcRenderer.invoke('assets:update', id, data),
    softDelete: (id: number) => ipcRenderer.invoke('assets:softDelete', id),
    sell: (id: number, date: string, price: number) =>
      ipcRenderer.invoke('assets:sell', id, date, price),
    saveFile: (base64: string, year: number, formatStr: string) =>
      ipcRenderer.invoke('assets:saveFile', base64, year, formatStr),
    openFile: (relativePath: string) => ipcRenderer.invoke('assets:openFile', relativePath)
  },
  yearEnd: {
    get: (year: number) => ipcRenderer.invoke('yearEnd:get', year),
    upsert: (year: number, data: Partial<YearEndSnapshot>) =>
      ipcRenderer.invoke('yearEnd:upsert', year, data),
    finalize: (year: number) => ipcRenderer.invoke('yearEnd:finalize', year),
    unfinalize: (year: number) => ipcRenderer.invoke('yearEnd:unfinalize', year)
  },
  exports: {
    yearEndPdf: (year: number) => ipcRenderer.invoke('exports:yearEndPdf', year),
    excel: (year: number) => ipcRenderer.invoke('exports:excel', year),
    timeTrackingCsv: (year: number) => ipcRenderer.invoke('exports:timeTrackingCsv', year)
  },
  documents: {
    openInvoicePdf: (id: number): Promise<void> =>
      ipcRenderer.invoke('documents:openInvoicePdf', id),
    copyInvoicePdf: (id: number): Promise<void> =>
      ipcRenderer.invoke('documents:copyInvoicePdf', id),
    revealInvoicePdf: (id: number): Promise<void> =>
      ipcRenderer.invoke('documents:revealInvoicePdf', id),
    exportInvoicePdf: (id: number): Promise<{ saved: boolean }> =>
      ipcRenderer.invoke('documents:exportInvoicePdf', id),
    getInvoicePdf: (id: number): Promise<PdfResult> =>
      ipcRenderer.invoke('documents:getInvoicePdf', id)
  },
  trash: {
    list: (): Promise<TrashItem[]> => ipcRenderer.invoke('trash:list'),
    restore: (batchId: string): Promise<RestoreResult> =>
      ipcRenderer.invoke('trash:restore', batchId)
  },
  reports: {
    overview: (year: number): Promise<OverviewReport> =>
      ipcRenderer.invoke('reports:overview', year),
    years: (): Promise<number[]> => ipcRenderer.invoke('reports:years'),
    yearEnd: (year: number): Promise<YearEndReport> => ipcRenderer.invoke('reports:yearEnd', year)
  },
  timeTracking: {
    list: (year: number): Promise<TimeEntry[]> => ipcRenderer.invoke('timeTracking:list', year),
    get: (id: number): Promise<TimeEntry | null> => ipcRenderer.invoke('timeTracking:get', id),
    create: (data: TimeEntryCreateInput): Promise<TimeEntry> =>
      ipcRenderer.invoke('timeTracking:create', data),
    update: (id: number, data: TimeEntryUpdateInput): Promise<TimeEntry> =>
      ipcRenderer.invoke('timeTracking:update', id, data),
    softDelete: (id: number) => ipcRenderer.invoke('timeTracking:softDelete', id),
    buildInvoiceDraft: (entryIds: number[]) =>
      ipcRenderer.invoke('timeTracking:buildInvoiceDraft', entryIds),
    markBilled: (entryIds: number[], invoiceId: number): Promise<void> =>
      ipcRenderer.invoke('timeTracking:markBilled', entryIds, invoiceId)
  },
  invoiceTemplates: {
    list: (): Promise<InvoiceTemplateListItem[]> => ipcRenderer.invoke('invoiceTemplates:list'),
    get: (fileName: string): Promise<InvoiceTemplateListItem> =>
      ipcRenderer.invoke('invoiceTemplates:get', fileName),
    create: (payload: InvoiceTemplateCreateInput) =>
      ipcRenderer.invoke('invoiceTemplates:create', payload),
    update: (fileName: string, payload: InvoiceTemplateCreateInput) =>
      ipcRenderer.invoke('invoiceTemplates:update', fileName, payload),
    delete: (fileName: string): Promise<void> =>
      ipcRenderer.invoke('invoiceTemplates:delete', fileName),
    apply: (fileName: string) => ipcRenderer.invoke('invoiceTemplates:apply', fileName)
  },
  ocr: {
    scanReceipt: (filePath: string, categoryOptions?: string[]): Promise<OCRScanResult> =>
      ipcRenderer.invoke('ocr:scanReceipt', filePath, categoryOptions || []),
    scanReceiptBuffer: (payload: {
      base64: string
      mimeType: string
      categoryOptions?: string[]
    }): Promise<OCRScanResult> => ipcRenderer.invoke('ocr:scanReceiptBuffer', payload)
  },
  updater: {
    getState: (): Promise<AppUpdateState> => ipcRenderer.invoke('updater:getState'),
    checkForUpdates: (): Promise<AppUpdateState> => ipcRenderer.invoke('updater:checkForUpdates'),
    installUpdate: (): Promise<{ started: boolean; reason?: string }> =>
      ipcRenderer.invoke('updater:installUpdate'),
    openDownloadPage: (): Promise<void> => ipcRenderer.invoke('updater:openDownloadPage'),
    onStateChanged: (callback: (state: AppUpdateState) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: AppUpdateState): void =>
        callback(state)
      ipcRenderer.on('updater:state', listener)
      return () => {
        ipcRenderer.removeListener('updater:state', listener)
      }
    }
  }
}

// ── App shell: platform and main → renderer events ───────────────
const appShell = {
  platform: process.platform,
  onNavigate: (callback: (path: string) => void): void => {
    ipcRenderer.on('app:navigate', (_event, path: string) => callback(path))
  },
  // Commands from the application menu, whose accelerators (⌘N, ⌘F, ⌘S) win over keydown.
  onCommand: (callback: (command: AppCommand) => void): void => {
    ipcRenderer.on('app:command', (_event, command: AppCommand) => callback(command))
  }
}

// Use `contextBridge` APIs to expose Electron APIs to the renderer.
// Context isolation is always required.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
    contextBridge.exposeInMainWorld('appShell', appShell)
  } catch (error) {
    console.error(error)
  }
}

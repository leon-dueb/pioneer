import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  Transaction,
  Customer,
  Invoice,
  InvoiceItem,
  Asset,
  AssetWithDepreciation,
  YearEndSnapshot,
  Settings,
  Category,
  Project,
  OCRScanResult,
  TimeEntry,
  TimeEntryCreateInput,
  TimeEntryUpdateInput,
  InvoiceTemplateCreateInput,
  InvoiceTemplateFileV1,
  InvoiceTemplateListItem,
  AppUpdateState,
  YearListQuery,
  YearListResult
} from '../shared/types'
import type {
  DeleteResult,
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

declare global {
  interface Window {
    electron: ElectronAPI
    appShell: {
      platform: NodeJS.Platform
      onNavigate: (callback: (path: string) => void) => void
      onCommand: (callback: (command: AppCommand) => void) => void
    }
    api: {
      settings: {
        checkInitialized: () => Promise<
          | { ready: true; folder: string }
          | {
              ready: false
              reason:
                | 'no-folder'
                | 'folder-not-accessible'
                | 'stores-not-initialized'
                | 'settings-unreadable'
              folder: string | null
              message: string
            }
        >
        get: () => Promise<Settings>
        getFolder: () => Promise<string | null>
        setCompany: (companyData: Partial<Settings['company']>) => Promise<void>
        setAccounts: (accounts: Settings['accounts']) => Promise<void>
        setActiveYear: (year: number) => Promise<void>
        setFakConfig: (config: { enabled: boolean; ratePercent: number | null }) => Promise<void>
        resetFolder: () => Promise<
          | { changed: true; folder: string }
          | { changed: false; canceled: true }
          | { changed: false; canceled: false; error: string }
        >
        getCategories: () => Promise<Category[]>
        getActiveCategories: () => Promise<Category[]>
        setCategories: (categories: Category[]) => Promise<void>
        getProjects: () => Promise<Project[]>
        getActiveProjects: () => Promise<Project[]>
        setProjects: (projects: Project[]) => Promise<void>
        getGeminiKeyStatus: () => Promise<{ configured: boolean }>
        setGeminiKey: (apiKey: string) => Promise<{ configured: boolean }>
        testGeminiKey: (apiKey: string | null) => Promise<{ ok: boolean }>
        deleteGeminiKey: () => Promise<{ configured: boolean }>
        getAppHealth: () => Promise<{
          folder: string | null
          dbConnected: boolean
          status: 'connected' | 'disconnected'
          lastCheckTime: string
          lastBackupDate: string | null
          backupCount: number
        }>
      }
      customers: {
        list: () => Promise<Customer[]>
        get: (id: number) => Promise<Customer | null>
        create: (data: Omit<Customer, 'id' | 'created_at' | 'deleted_at'>) => Promise<Customer>
        update: (id: number, data: Partial<Customer>) => Promise<Customer>
        softDelete: (id: number) => Promise<DeleteResult>
      }
      transactions: {
        list: (year: number) => Promise<Transaction[]>
        listPaged: (query: YearListQuery) => Promise<YearListResult<Transaction>>
        get: (id: number) => Promise<Transaction | null>
        /** How many live bookings carry this category name (read-only). */
        countByCategory: (categoryName: string) => Promise<number>
        create: (data: TransactionCreateInput) => Promise<Transaction>
        update: (id: number, data: Partial<Transaction>) => Promise<Transaction>
        softDelete: (id: number) => Promise<DeleteResult>
        getNextReceiptNumber: (year: number) => Promise<number>
        pickAndSaveReceipt: (year: number, baseName: string) => Promise<string | null>
        saveReceiptBuffer: (
          year: number,
          baseName: string,
          payload: { base64: string; ext: string }
        ) => Promise<string>
        /** Shows the receipt in Finder. */
        openReceipt: (relativePath: string) => Promise<void>
        /** Opens the receipt in its default app. */
        openReceiptFile: (relativePath: string) => Promise<void>
        getReceiptPreview: (relativePath: string) => Promise<{ dataUrl: string; mimeType: string }>
        saveExpense: (input: SaveExpenseInput) => Promise<Transaction>
        recordPayment: (id: number, input: PaymentInput) => Promise<Transaction>
        undoPayment: (id: number) => Promise<Transaction>
      }
      invoices: {
        list: (year: number) => Promise<Invoice[]>
        listPaged: (query: YearListQuery) => Promise<YearListResult<Invoice>>
        get: (id: number) => Promise<Invoice | null>
        create: (data: InvoiceCreateInput) => Promise<Invoice>
        update: (id: number, data: Partial<Invoice>) => Promise<Invoice>
        markSent: (id: number) => Promise<Invoice>
        generatePdf: (id: number) => Promise<{ pdf_path: string }>
        regenerateIfSent: (id: number) => Promise<{ regenerated: boolean; pdf_path: string | null }>
        openPdf: (relativePath: string) => Promise<void>
        getPdfPreview: (id: number) => Promise<{ pdf_path: string; dataUrl: string }>
        cancel: (id: number) => Promise<Invoice>
        markPaid: (id: number, payment: PaymentInput) => Promise<InvoicePaymentResult>
        undoPayment: (id: number) => Promise<Invoice>
        softDelete: (id: number) => Promise<DeleteResult>
        save: (input: SaveInvoiceInput) => Promise<Invoice>
        /** Renders the unsaved draft as PDF (dataUrl) without saving anything or using up an
         * invoice number; rejects with a message the editor can show as is. */
        previewDraft: (draft: InvoiceDraftInput) => Promise<PdfResult>
        importPdf: (input: ImportIncomeInput) => Promise<ImportIncomeResult>
        replaceImportedPdf: (id: number, input: ImportIncomeInput) => Promise<Invoice>
        /** Corrects an imported invoice's metadata; its stored PDF stays as it is. */
        updateImported: (id: number, input: UpdateImportedInvoiceInput) => Promise<Invoice>
        uncancel: (id: number) => Promise<Invoice>
      }
      invoiceItems: {
        list: (invoiceId: number) => Promise<InvoiceItem[]>
        get: (id: number) => Promise<InvoiceItem | null>
        create: (
          data: Omit<InvoiceItem, 'id' | 'created_at' | 'deleted_at'>
        ) => Promise<InvoiceItem>
        update: (id: number, data: Partial<InvoiceItem>) => Promise<InvoiceItem>
        softDelete: (id: number) => Promise<void>
      }
      assets: {
        // Both resolve through toComputedAsset(), so the depreciation fields
        // are always present — the renderer must not recompute them.
        list: () => Promise<AssetWithDepreciation[]>
        get: (id: number) => Promise<AssetWithDepreciation | null>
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
        ) => Promise<Asset>
        update: (id: number, data: Partial<Asset>) => Promise<Asset>
        softDelete: (id: number) => Promise<DeleteResult>
        sell: (id: number, date: string, price: number) => Promise<Asset>
        saveFile: (base64: string, year: number, formatStr: string) => Promise<string>
        openFile: (relativePath: string) => Promise<void>
      }
      yearEnd: {
        get: (year: number) => Promise<YearEndSnapshot | null>
        upsert: (year: number, data: Partial<YearEndSnapshot>) => Promise<YearEndSnapshot>
        finalize: (year: number) => Promise<YearEndSnapshot>
        unfinalize: (year: number) => Promise<YearEndSnapshot>
      }
      exports: {
        yearEndPdf: (year: number) => Promise<{ file_path: string }>
        excel: (year: number) => Promise<{ file_path: string }>
        timeTrackingCsv: (year: number) => Promise<{ file_path: string }>
      }
      documents: {
        openInvoicePdf: (id: number) => Promise<void>
        copyInvoicePdf: (id: number) => Promise<void>
        revealInvoicePdf: (id: number) => Promise<void>
        exportInvoicePdf: (id: number) => Promise<{ saved: boolean }>
        getInvoicePdf: (id: number) => Promise<PdfResult>
      }
      trash: {
        list: () => Promise<TrashItem[]>
        restore: (batchId: string) => Promise<RestoreResult>
      }
      reports: {
        overview: (year: number) => Promise<OverviewReport>
        /** Years with any non-deleted transaction, invoice, time entry or asset, newest first. */
        years: () => Promise<number[]>
        yearEnd: (year: number) => Promise<YearEndReport>
      }
      timeTracking: {
        list: (year: number) => Promise<TimeEntry[]>
        get: (id: number) => Promise<TimeEntry | null>
        create: (data: TimeEntryCreateInput) => Promise<TimeEntry>
        update: (id: number, data: TimeEntryUpdateInput) => Promise<TimeEntry>
        softDelete: (id: number) => Promise<DeleteResult>
        buildInvoiceDraft: (entryIds: number[]) => Promise<{
          project_id: string
          totalMinutes: number
          totalAmount: number
          sourceEntryIds: number[]
          items: InvoiceTemplateFileV1['lineItems']
        }>
        markBilled: (entryIds: number[], invoiceId: number) => Promise<void>
      }
      invoiceTemplates: {
        list: () => Promise<InvoiceTemplateListItem[]>
        get: (fileName: string) => Promise<InvoiceTemplateListItem>
        create: (payload: InvoiceTemplateCreateInput) => Promise<{
          fileName: string
          template: InvoiceTemplateFileV1
        }>
        update: (
          fileName: string,
          payload: InvoiceTemplateCreateInput
        ) => Promise<{
          fileName: string
          template: InvoiceTemplateFileV1
        }>
        delete: (fileName: string) => Promise<DeleteResult>
        apply: (fileName: string) => Promise<InvoiceTemplateFileV1 & { fileName: string }>
      }
      ocr: {
        scanReceipt: (filePath: string, categoryOptions?: string[]) => Promise<OCRScanResult>
        scanReceiptBuffer: (payload: {
          base64: string
          mimeType: string
          categoryOptions?: string[]
        }) => Promise<OCRScanResult>
      }
      updater: {
        getState: () => Promise<AppUpdateState>
        checkForUpdates: () => Promise<AppUpdateState>
        installUpdate: () => Promise<{ started: boolean; reason?: string }>
        openDownloadPage: () => Promise<void>
        onStateChanged: (callback: (state: AppUpdateState) => void) => () => void
      }
    }
  }
}
